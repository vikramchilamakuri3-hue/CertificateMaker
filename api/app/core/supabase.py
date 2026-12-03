"""
Thin async gateway to Supabase.

Two rules shape this file:

1. Every data call is made with the *caller's* access token, never a
   service-role key. Postgres RLS therefore decides what a request may
   read or write, even if the API has a bug.
2. Errors are translated once, here, into ApiError with a message a
   human can act on.
"""
from __future__ import annotations

import logging
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import httpx

from .errors import ApiError, to_api_error

logger = logging.getLogger("certificatemaker.supabase")

FilterValue = str


class SupabaseGateway:
    def __init__(
        self,
        url: str,
        anon_key: str,
        client: Optional[httpx.AsyncClient] = None,
        timeout: float = 25.0,
    ) -> None:
        self.url = url.rstrip("/")
        self.anon_key = anon_key
        self._client = client or httpx.AsyncClient(
            base_url=self.url,
            timeout=httpx.Timeout(timeout),
            headers={"apikey": self.anon_key},
        )

    # ------------------------------------------------------------------ plumbing
    @property
    def client(self) -> httpx.AsyncClient:
        return self._client

    async def aclose(self) -> None:
        await self._client.aclose()

    def _auth_header(self, token: Optional[str]) -> Dict[str, str]:
        return {"Authorization": f"Bearer {token or self.anon_key}"}

    async def _request(
        self,
        method: str,
        path: str,
        *,
        token: Optional[str] = None,
        params: Optional[Dict[str, Any]] = None,
        json: Optional[Any] = None,
        content: Optional[bytes] = None,
        headers: Optional[Dict[str, str]] = None,
        prefer: Optional[str] = None,
    ) -> httpx.Response:
        merged: Dict[str, str] = {"apikey": self.anon_key, **self._auth_header(token)}
        if prefer:
            merged["Prefer"] = prefer
        if headers:
            merged.update(headers)

        try:
            response = await self._client.request(
                method, path, params=params, json=json, content=content, headers=merged
            )
        except httpx.TimeoutException as exc:
            logger.warning("Supabase timeout on %s %s", method, path)
            raise ApiError(504, "The database took too long to respond. Please try again.") from exc
        except httpx.HTTPError as exc:
            logger.warning("Supabase transport error on %s %s: %s", method, path, exc)
            raise ApiError(502, "Cannot reach the database right now. Please try again.") from exc

        if response.status_code >= 400:
            raise to_api_error(self._error_message(response), response.status_code)
        return response

    @staticmethod
    def _error_message(response: httpx.Response) -> str:
        try:
            payload = response.json()
        except ValueError:
            return response.text or f"Upstream error {response.status_code}"
        if isinstance(payload, dict):
            for key in ("message", "error_description", "msg", "error", "hint", "details"):
                value = payload.get(key)
                if isinstance(value, str) and value:
                    return value
        return f"Upstream error {response.status_code}"

    # ---------------------------------------------------------------------- auth
    async def sign_up(self, email: str, password: str, metadata: Dict[str, Any]) -> Dict[str, Any]:
        response = await self._request(
            "POST", "/auth/v1/signup", json={"email": email, "password": password, "data": metadata}
        )
        return response.json()

    async def sign_in(self, email: str, password: str) -> Dict[str, Any]:
        response = await self._request(
            "POST",
            "/auth/v1/token",
            params={"grant_type": "password"},
            json={"email": email, "password": password},
        )
        return response.json()

    async def refresh(self, refresh_token: str) -> Dict[str, Any]:
        response = await self._request(
            "POST",
            "/auth/v1/token",
            params={"grant_type": "refresh_token"},
            json={"refresh_token": refresh_token},
        )
        return response.json()

    async def get_user(self, token: str) -> Dict[str, Any]:
        response = await self._request("GET", "/auth/v1/user", token=token)
        return response.json()

    async def sign_out(self, token: str) -> None:
        await self._request("POST", "/auth/v1/logout", token=token)

    async def send_recovery(self, email: str, redirect_to: str) -> None:
        await self._request(
            "POST", "/auth/v1/recover", json={"email": email, "redirect_to": redirect_to}
        )

    async def set_password(self, token: str, password: str) -> Dict[str, Any]:
        response = await self._request("PUT", "/auth/v1/user", token=token, json={"password": password})
        return response.json()

    # ----------------------------------------------------------------- PostgREST
    @staticmethod
    def _params(
        columns: str,
        filters: Optional[Dict[str, FilterValue]] = None,
        order: Optional[str] = None,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        extra: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        params: Dict[str, Any] = {"select": columns}
        if filters:
            params.update(filters)
        if order:
            params["order"] = order
        if limit is not None:
            params["limit"] = str(limit)
        if offset is not None:
            params["offset"] = str(offset)
        if extra:
            params.update(extra)
        return params

    async def select(
        self,
        table: str,
        *,
        token: str,
        columns: str = "*",
        filters: Optional[Dict[str, FilterValue]] = None,
        order: Optional[str] = None,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
        count: bool = False,
        single: bool = False,
        extra_params: Optional[Dict[str, Any]] = None,
    ) -> Tuple[List[Dict[str, Any]], Optional[int]]:
        prefer = "count=exact" if count else None
        response = await self._request(
            "GET",
            f"/rest/v1/{table}",
            token=token,
            params=self._params(columns, filters, order, limit, offset, extra_params),
            prefer=prefer,
        )
        payload = response.json()
        if single:
            rows = [payload] if isinstance(payload, dict) else payload
        else:
            rows = payload or []
        total = None
        if count:
            content_range = response.headers.get("content-range", "")
            if "/" in content_range:
                _, _, total_part = content_range.partition("/")
                if total_part.isdigit():
                    total = int(total_part)
        return rows, total

    async def insert(
        self,
        table: str,
        rows: Sequence[Dict[str, Any]],
        *,
        token: str,
        returning: bool = True,
    ) -> List[Dict[str, Any]]:
        response = await self._request(
            "POST",
            f"/rest/v1/{table}",
            token=token,
            json=list(rows),
            prefer="return=representation" if returning else "return=minimal",
        )
        if not returning:
            return []
        payload = response.json()
        return payload if isinstance(payload, list) else [payload]

    async def update(
        self,
        table: str,
        values: Dict[str, Any],
        *,
        token: str,
        filters: Dict[str, FilterValue],
        returning: bool = True,
    ) -> List[Dict[str, Any]]:
        response = await self._request(
            "PATCH",
            f"/rest/v1/{table}",
            token=token,
            params=filters,
            json=values,
            prefer="return=representation" if returning else "return=minimal",
        )
        if not returning:
            return []
        payload = response.json()
        return payload if isinstance(payload, list) else [payload]

    async def delete(
        self, table: str, *, token: str, filters: Dict[str, FilterValue]
    ) -> None:
        await self._request("DELETE", f"/rest/v1/{table}", token=token, params=filters)

    async def rpc(
        self, name: str, args: Dict[str, Any], *, token: Optional[str] = None
    ) -> Any:
        response = await self._request("POST", f"/rest/v1/rpc/{name}", token=token, json=args)
        if not response.content:
            return None
        return response.json()

    # ------------------------------------------------------------------- storage
    async def upload(
        self,
        bucket: str,
        path: str,
        content: bytes,
        content_type: str,
        *,
        token: str,
    ) -> str:
        await self._request(
            "POST",
            f"/storage/v1/object/{bucket}/{path}",
            token=token,
            content=content,
            headers={"Content-Type": content_type, "x-upsert": "true"},
        )
        return f"{self.url}/storage/v1/object/public/{bucket}/{path}"

    async def signed_url(self, bucket: str, path: str, *, token: str, expires_in: int = 600) -> Optional[str]:
        response = await self._request(
            "POST",
            f"/storage/v1/object/sign/{bucket}/{path}",
            token=token,
            json={"expiresIn": expires_in},
        )
        payload = response.json()
        signed = payload.get("signedURL") or payload.get("signedUrl")
        if not signed:
            return None
        if signed.startswith("http"):
            return signed
        return f"{self.url}/storage/v1{signed}"
