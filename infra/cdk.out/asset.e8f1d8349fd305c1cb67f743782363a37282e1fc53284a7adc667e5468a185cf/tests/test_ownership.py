"""Tests for the ownership check (spec section 4.1 NOT_FOUND behaviour)."""
import sys
from pathlib import Path
import pytest
import boto3
from moto import mock_aws

sys.path.insert(0, str(Path(__file__).parents[3]))


@pytest.fixture
def dynamo_table(monkeypatch):
    """Spin up a moto DynamoDB table and patch TABLE_NAME."""
    with mock_aws():
        monkeypatch.setenv("TABLE_NAME", "kkb-main")
        monkeypatch.setenv("AWS_DEFAULT_REGION", "ap-south-1")
        monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
        monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")
        import importlib, services.common.dynamo as dmod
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


def test_require_owns_raises_when_missing(dynamo_table):
    from services.common.ownership import require_owns
    from services.common.errors import KkbError, Code
    with pytest.raises(KkbError) as exc_info:
        require_owns("user_abc", "wed_xyz", resource=dynamo_table)
    assert exc_info.value.code == Code.NOT_FOUND
    assert exc_info.value.http_status == 404


def test_require_owns_returns_item_when_present(dynamo_table):
    from services.common.ownership import require_owns
    # Insert membership item
    dynamo_table.Table("kkb-main").put_item(Item={
        "PK": "USER#user_abc",
        "SK": "WED#wed_xyz",
        "title": "Riya ki Shaadi",
    })
    item = require_owns("user_abc", "wed_xyz", resource=dynamo_table)
    assert item["title"] == "Riya ki Shaadi"


def test_require_owns_different_user_cant_access(dynamo_table):
    from services.common.ownership import require_owns
    from services.common.errors import KkbError, Code
    # Only user_abc has access
    dynamo_table.Table("kkb-main").put_item(Item={
        "PK": "USER#user_abc",
        "SK": "WED#wed_xyz",
        "title": "Test",
    })
    with pytest.raises(KkbError) as exc_info:
        require_owns("user_other", "wed_xyz", resource=dynamo_table)
    assert exc_info.value.code == Code.NOT_FOUND
