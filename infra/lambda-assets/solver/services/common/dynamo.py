"""Thin DynamoDB helpers used by all Lambda functions."""
from __future__ import annotations
import os
import boto3
from boto3.dynamodb.conditions import Key, Attr
from botocore.exceptions import ClientError
from typing import Any

TABLE_NAME = os.environ.get("TABLE_NAME", "kkb-main")


def _table(resource=None):
    if resource is None:
        resource = boto3.resource("dynamodb", region_name=os.environ.get("AWS_REGION", "ap-south-1"))
    return resource.Table(TABLE_NAME)


# ---------------------------------------------------------------------------
# Single-item operations
# ---------------------------------------------------------------------------

def get_item(pk: str, sk: str, *, consistent: bool = False, resource=None) -> dict | None:
    resp = _table(resource).get_item(
        Key={"PK": pk, "SK": sk},
        ConsistentRead=consistent,
    )
    return resp.get("Item")


def put_item(item: dict, *, condition: str | None = None,
             expr_names: dict | None = None,
             expr_vals: dict | None = None, resource=None) -> None:
    kwargs: dict[str, Any] = {"Item": item}
    if condition:
        kwargs["ConditionExpression"] = condition
    if expr_names:
        kwargs["ExpressionAttributeNames"] = expr_names
    if expr_vals:
        kwargs["ExpressionAttributeValues"] = expr_vals
    try:
        _table(resource).put_item(**kwargs)
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise ConditionalCheckFailed(e) from e
        raise


def update_item(pk: str, sk: str, *,
                update_expr: str,
                condition_expr: str | None = None,
                expr_names: dict | None = None,
                expr_vals: dict | None = None,
                return_values: str = "ALL_NEW",
                resource=None) -> dict:
    kwargs: dict[str, Any] = {
        "Key": {"PK": pk, "SK": sk},
        "UpdateExpression": update_expr,
        "ReturnValues": return_values,
    }
    if condition_expr:
        kwargs["ConditionExpression"] = condition_expr
    if expr_names:
        kwargs["ExpressionAttributeNames"] = expr_names
    if expr_vals:
        kwargs["ExpressionAttributeValues"] = expr_vals
    try:
        resp = _table(resource).update_item(**kwargs)
        return resp.get("Attributes", {})
    except ClientError as e:
        if e.response["Error"]["Code"] == "ConditionalCheckFailedException":
            raise ConditionalCheckFailed(e) from e
        raise


def delete_item(pk: str, sk: str, resource=None) -> None:
    _table(resource).delete_item(Key={"PK": pk, "SK": sk})


# ---------------------------------------------------------------------------
# Query / scan
# ---------------------------------------------------------------------------

def query(pk: str, *,
          sk_prefix: str | None = None,
          sk_begins: str | None = None,
          limit: int | None = None,
          cursor: str | None = None,
          consistent: bool = False,
          index_name: str | None = None,
          resource=None) -> tuple[list[dict], str | None]:
    """
    Returns (items, next_cursor).
    next_cursor is None when there are no more pages.
    """
    kce = Key("PK").eq(pk)
    if sk_begins:
        kce = kce & Key("SK").begins_with(sk_begins)
    elif sk_prefix:
        kce = kce & Key("SK").begins_with(sk_prefix)

    kwargs: dict[str, Any] = {
        "KeyConditionExpression": kce,
        "ConsistentRead": consistent,
    }
    if limit:
        kwargs["Limit"] = limit
    if cursor:
        import base64, json
        kwargs["ExclusiveStartKey"] = json.loads(base64.b64decode(cursor))
    if index_name:
        kwargs["IndexName"] = index_name

    items: list[dict] = []
    next_cursor = None
    tbl = _table(resource)

    # Paginate fully unless a limit is set
    while True:
        resp = tbl.query(**kwargs)
        items.extend(resp.get("Items", []))
        last = resp.get("LastEvaluatedKey")
        if not last:
            break
        if limit and len(items) >= limit:
            import base64, json
            next_cursor = base64.b64encode(json.dumps(last).encode()).decode()
            break
        kwargs["ExclusiveStartKey"] = last

    return items, next_cursor


def batch_write(items: list[dict], resource=None) -> None:
    """Write up to N items; handles the 25-item DynamoDB batch limit."""
    tbl = _table(resource)
    with tbl.batch_writer() as batch:
        for item in items:
            batch.put_item(Item=item)


def transact_write(transact_items: list[dict], resource=None) -> None:
    client = boto3.client("dynamodb", region_name=os.environ.get("AWS_REGION", "ap-south-1"))
    try:
        client.transact_write_items(TransactItems=transact_items)
    except ClientError as e:
        code = e.response["Error"]["Code"]
        if code in ("TransactionCanceledException", "ConditionalCheckFailedException"):
            raise TransactionCanceled(e) from e
        raise


# ---------------------------------------------------------------------------
# Custom exceptions
# ---------------------------------------------------------------------------

class ConditionalCheckFailed(Exception):
    """Raised when a DynamoDB ConditionExpression fails (optimistic lock)."""
    def __init__(self, original: ClientError):
        self.original = original
        super().__init__(str(original))


class TransactionCanceled(Exception):
    def __init__(self, original: ClientError):
        self.original = original
        super().__init__(str(original))
