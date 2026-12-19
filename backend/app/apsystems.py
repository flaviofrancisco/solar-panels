"""Client for the APsystems OpenAPI (end user manual v1.8)."""

import base64
import hashlib
import hmac
import time
import uuid
from typing import Any, Protocol

import httpx

BASE_URL = "https://api.apsystemsema.com:9282"
SIGNATURE_METHOD = "HmacSHA256"
NO_DATA = 1001

MESSAGES = {
    1000: "APsystems reported a problem with the data.",
    2001: "APsystems doesn't recognise APP_ID. Check it in .env.",
    2002: "This APsystems API account is not authorized.",
    2003: "The APsystems API account authorization has expired. Renew it with APsystems.",
    2004: "This API account has no access to that system. Check SID in .env.",
    2005: "The APsystems request quota for this account is used up. Saved data still works.",
    4000: "APsystems rejected the request. Check APP_SECRET in .env.",
    4001: "APsystems rejected the request parameters. Check SID in .env.",
    5000: "APsystems had an internal error. Try again later.",
    7001: "The APsystems server is at its access limit. Try again later.",
    7002: "Too many requests to APsystems. Wait a minute, then try again.",
}


class APsystemsError(Exception):
    def __init__(self, message: str, code: int | None = None):
        super().__init__(message)
        self.message = message
        self.code = code


class Client(Protocol):
    async def get(self, path: str, params: dict[str, str]) -> Any: ...


def sign(secret: str, timestamp: str, nonce: str, app_id: str, path: str, method: str) -> str:
    # Only the last path segment is signed, not the full path.
    segment = path.rsplit("/", 1)[-1]
    message = "/".join([timestamp, nonce, app_id, segment, method, SIGNATURE_METHOD])
    digest = hmac.new(secret.encode(), message.encode(), hashlib.sha256).digest()
    return base64.b64encode(digest).decode()


class APsystemsClient:
    def __init__(self, app_id: str, app_secret: str, transport: httpx.AsyncBaseTransport | None = None):
        self._app_id = app_id
        self._secret = app_secret
        self._transport = transport

    async def get(self, path: str, params: dict[str, str]) -> Any:
        """Return the `data` field, or None when APsystems has no data."""
        timestamp = str(int(time.time() * 1000))
        nonce = uuid.uuid4().hex
        headers = {
            "X-CA-AppId": self._app_id,
            "X-CA-Timestamp": timestamp,
            "X-CA-Nonce": nonce,
            "X-CA-Signature-Method": SIGNATURE_METHOD,
            "X-CA-Signature": sign(self._secret, timestamp, nonce, self._app_id, path, "GET"),
        }
        try:
            async with httpx.AsyncClient(
                base_url=BASE_URL, timeout=30, transport=self._transport
            ) as http:
                response = await http.get(path, params=params, headers=headers)
                response.raise_for_status()
                body = response.json()
                code = int(body["code"])
        except httpx.HTTPError as error:
            raise APsystemsError("Couldn't reach APsystems. Check your connection.") from error
        except (ValueError, KeyError, TypeError) as error:
            raise APsystemsError("APsystems sent a response this app can't read.") from error

        if code == NO_DATA:
            return None
        if code != 0:
            raise APsystemsError(MESSAGES.get(code, f"APsystems returned error {code}."), code)
        return body.get("data")
