"""Error envelope helpers matching spec section 4.1."""
from typing import Any


# ---------------------------------------------------------------------------
# All error codes from spec table 4.1
# ---------------------------------------------------------------------------
class Code:
    VALIDATION_FAILED   = "VALIDATION_FAILED"
    UNAUTHENTICATED     = "UNAUTHENTICATED"
    NOT_FOUND           = "NOT_FOUND"
    VERSION_CONFLICT    = "VERSION_CONFLICT"
    DUPLICATE           = "DUPLICATE"
    TOO_LARGE           = "TOO_LARGE"
    RULE_INVALID        = "RULE_INVALID"
    TABLE_FULL          = "TABLE_FULL"
    RATE_LIMITED        = "RATE_LIMITED"
    INTERNAL            = "INTERNAL"
    # gossip-specific
    EXTRACTION_INVALID  = "EXTRACTION_INVALID"
    # solver-specific
    SOLVER_TIMEOUT      = "SOLVER_TIMEOUT"


# Default Hinglish messages per code
_MESSAGES: dict[str, tuple[int, str, str]] = {
    # code: (http_status, message_en, message_hi)
    Code.VALIDATION_FAILED:  (400, "Request body is invalid.",
                                    "Request galat hai. Fields check karo."),
    Code.UNAUTHENTICATED:    (401, "Missing or expired token.",
                                    "Login kar lo, token expire ho gaya."),
    Code.NOT_FOUND:          (404, "Resource not found.",
                                    "Yeh cheez nahi mili."),
    Code.VERSION_CONFLICT:   (409, "This item changed since you loaded it.",
                                    "Kisi aur ne pehle badal diya. Naya version dekh lo."),
    Code.DUPLICATE:          (409, "A shaadi with that title already exists.",
                                    "Is naam ki shaadi pehle se hai."),
    Code.TOO_LARGE:          (413, "File or guest list is too large.",
                                    "Yeh bahut bada hai. Thoda kam karo."),
    Code.RULE_INVALID:       (422, "Rule references an unknown guest or feature.",
                                    "Niyam mein galat guest ya feature hai."),
    Code.TABLE_FULL:         (422, "That table is already full.",
                                    "Yeh table bhar gaya hai."),
    Code.RATE_LIMITED:       (429, "Too many solve jobs running. Try again soon.",
                                    "Bahut kaam chal raha hai. Thodi der baad try karo."),
    Code.INTERNAL:           (500, "An unexpected error occurred.",
                                    "Kuch gadbad ho gayi. Dobara try karo."),
    Code.EXTRACTION_INVALID: (500, "Bedrock returned an invalid rule structure.",
                                    "Rules samajh nahi aaye. Dobara gossip bhejo."),
    Code.SOLVER_TIMEOUT:     (500, "Solver ran out of time.",
                                    "Itne log, itni shartein! Thoda time aur do."),
}


class KkbError(Exception):
    """Raise anywhere in a handler; the router converts it to an error response."""

    def __init__(self, code: str, *, details: Any = None,
                 message: str | None = None, message_hi: str | None = None):
        self.code = code
        self.http_status, default_msg, default_hi = _MESSAGES.get(
            code, (500, "Unexpected error.", "Kuch gadbad ho gayi.")
        )
        self.message    = message    or default_msg
        self.message_hi = message_hi or default_hi
        self.details    = details or {}
        super().__init__(self.message)


def error_response(exc: KkbError) -> dict:
    """Build the standard error envelope dict."""
    return {
        "error": {
            "code":      exc.code,
            "message":   exc.message,
            "messageHi": exc.message_hi,
            "details":   exc.details,
        }
    }
