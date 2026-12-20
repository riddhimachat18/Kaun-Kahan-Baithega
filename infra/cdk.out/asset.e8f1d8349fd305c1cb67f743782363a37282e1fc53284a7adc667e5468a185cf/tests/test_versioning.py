"""Tests for optimistic locking — VERSION_CONFLICT path (spec section 4.1)."""
import sys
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


def _put_guest(resource, version=1):
    resource.Table("kkb-main").put_item(Item={
        "PK": "WED#wed_01",
        "SK": "GST#gst_01",
        "name": "Test Guest",
        "version": version,
    })


def test_update_with_correct_version_succeeds(table):
    from services.common.dynamo import update_item
    _put_guest(table, version=1)
    updated = update_item(
        "WED#wed_01", "GST#gst_01",
        update_expr="SET #n = :n, #v = :newv",
        condition_expr="#v = :expected",
        expr_names={"#v": "version", "#n": "name"},
        expr_vals={":expected": 1, ":newv": 2, ":n": "Updated Guest"},
        resource=table,
    )
    assert updated["version"] == 2
    assert updated["name"] == "Updated Guest"


def test_update_with_stale_version_raises(table):
    from services.common.dynamo import update_item, ConditionalCheckFailed
    _put_guest(table, version=3)
    with pytest.raises(ConditionalCheckFailed):
        update_item(
            "WED#wed_01", "GST#gst_01",
            update_expr="SET #n = :n, #v = :newv",
            condition_expr="#v = :expected",
            expr_names={"#v": "version", "#n": "name"},
            expr_vals={":expected": 1, ":newv": 2, ":n": "Should Fail"},
            resource=table,
        )


def test_current_item_readable_after_conflict(table):
    """After a VERSION_CONFLICT the handler fetches and returns details.current."""
    from services.common.dynamo import update_item, get_item, ConditionalCheckFailed
    _put_guest(table, version=5)
    try:
        update_item(
            "WED#wed_01", "GST#gst_01",
            update_expr="SET #v = :newv",
            condition_expr="#v = :expected",
            expr_names={"#v": "version"},
            expr_vals={":expected": 1, ":newv": 2},
            resource=table,
        )
        pytest.fail("Should have raised ConditionalCheckFailed")
    except ConditionalCheckFailed:
        current = get_item("WED#wed_01", "GST#gst_01", resource=table)
        assert current["version"] == 5
