"""ULID-based ID generation with type prefixes (spec section 2.1)."""
import ulid as _ulid

_PREFIXES = {
    "wedding":  "wed_",
    "event":    "evt_",
    "guest":    "gst_",
    "family":   "fam_",
    "table":    "tbl_",
    "feature":  "ftr_",
    "rule":     "con_",
    "gossip":   "gsp_",
    "job":      "job_",
    "plan":     "pln_",
    "clash":    "clh_",
}


def new_id(kind: str) -> str:
    """Return a new ULID prefixed with the entity type, e.g. 'gst_01JF91…'."""
    prefix = _PREFIXES.get(kind)
    if prefix is None:
        raise ValueError(f"Unknown entity kind: {kind!r}. Valid: {list(_PREFIXES)}")
    return prefix + str(_ulid.new())
