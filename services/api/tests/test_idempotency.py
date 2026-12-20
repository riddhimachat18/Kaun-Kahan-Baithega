"""Tests for Idempotency-Key replay (spec section 4.1)."""
import sys, json, time
from pathlib import Path
import pytest
import boto3
from moto import mock_aws

sys.path.insert(0, str(Path(__file__).parents[3]))


@pytest.fixture
def table(monkeypatch):
    with mock_aws():
        monkeypatch.setenv("TABLE_NAME", "kkb-main")
        monkeypatch.setenv("AWS_DEFAULT_REGION", "ap-south-1")
        monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
        monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")
        import importlib
        import services.common.dynamo as dmod
        importlib.reload(dmod)
        resource = boto3.resource("dynamodb", region_name="ap-south-1")
        resource.create_table(
            TableName="kkb-main",
            KeySchema=[
                {"AttributeName": "PK", "KeyType": "HASH"},
                {"AttributeName": "SK", "KeyType": "RANGE"},
            ],
            AttributeDefinitions=[
                {"AttributeName": "PK", "AttributeType": "S"},
                {"AttributeName": "SK", "AttributeType": "S"},
            ],
            BillingMode="PAY_PER_REQUEST",
        )
        yield resource


def _idempotent_post(key, resource, fn):
    """Minimal replica of the idempotency wrapper described in design section 3.5."""
    from services.common.dynamo import get_item, put_item
    if not key:
        return fn()
    stored = get_item(f"IDEM#{key}", "META", resource=resource)
    if stored:
        return stored["responseStatus"], json.loads(stored["responseBody"])
    status, body = fn()
    put_item({
        "PK": f"IDEM#{key}",
        "SK": "META",
        "responseStatus": status,
        "responseBody": json.dumps(body),
        "ttl": int(time.time()) + 86400,
    }, resource=resource)
    return status, body


def test_same_key_returns_same_response(table):
    call_count = {"n": 0}

    def create_wedding():
        call_count["n"] += 1
        return 201, {"wedding": {"id": f"wed_{call_count['n']}", "title": "Test ki Shaadi"}}

    status1, body1 = _idempotent_post("key-aaa", table, create_wedding)
    status2, body2 = _idempotent_post("key-aaa", table, create_wedding)

    assert status1 == status2 == 201
    assert body1 == body2
    # fn was only called once
    assert call_count["n"] == 1


def test_different_keys_produce_different_items(table):
    counter = {"n": 0}

    def create():
        counter["n"] += 1
        return 201, {"id": f"item_{counter['n']}"}

    _, b1 = _idempotent_post("key-bbb", table, create)
    _, b2 = _idempotent_post("key-ccc", table, create)

    assert b1["id"] != b2["id"]
    assert counter["n"] == 2


def test_no_key_always_calls_fn(table):
    counter = {"n": 0}

    def create():
        counter["n"] += 1
        return 201, {"id": f"item_{counter['n']}"}

    _idempotent_post(None, table, create)
    _idempotent_post(None, table, create)
    assert counter["n"] == 2
