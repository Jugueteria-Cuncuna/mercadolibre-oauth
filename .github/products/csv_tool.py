"""CSV adapter for seller.yml. Standard library only, no network or credentials."""
import csv
import io
import json
import re
import sys
from pathlib import Path

EDIT = {
    "inventory": ["new_quantity"],
    "prices": ["new_price"],
    "update": ["new_status", "new_family_name", "new_description"],
    "pictures": ["new_primary_picture_url"],
}
HEADERS = ["id", "sku", "title", "available_quantity", "new_quantity", "store_id", "price", "new_price",
           "status", "new_status", "family_name", "new_family_name", "new_description",
           "user_product_id", "category_id", "currency_id", "sold_quantity", "permalink",
           "expected_primary_id", "new_primary_picture_url"]
CREATE = ["family_name", "category_id", "price", "available_quantity", "picture_url", "brand",
          "sku", "gtin", "store_id", "condition", "listing_type_id", "attributes_json"]


def protect(value):
    if isinstance(value, str) and re.match(r"^\s*[=+@\-]", value):
        return "'" + value
    return value


def catalog(source, target):
    with source.open(encoding="utf-8") as data, target.open("x", encoding="utf-8-sig", newline="") as out:
        writer = csv.DictWriter(out, HEADERS, delimiter=";")
        writer.writeheader()
        for line in data:
            item = json.loads(line)
            item["sku"] = next((a.get("value_name") for a in item["attributes"] if a.get("id") == "SELLER_SKU"), "")
            item["expected_primary_id"] = next((p.get("id") for p in item.get("pictures", [])), "")
            writer.writerow({k: protect(item.get(k)) for k in HEADERS})


def parse(operation, text):
    text = text.lstrip("\ufeff").strip()
    if not text or "\0" in text:
        raise ValueError("Missing CSV or invalid encoding")
    sep = ";" if ";" in text.splitlines()[0] else ","
    records = csv.reader(io.StringIO(text, newline=""), delimiter=sep, strict=True)
    header = [k.strip().lower() for k in next(records)]
    if len(header) != len(set(header)) or "" in header:
        raise ValueError("Duplicate or empty column name")
    if operation == "import":
        allowed = set(CREATE)
        required = set(CREATE[:5])
    else:
        allowed = set(HEADERS)
        required = {"id", "sku", "expected_primary_id", "new_primary_picture_url"} if operation == "pictures" else {"id"}
        if not set(EDIT[operation]).intersection(header):
            raise ValueError("Missing edit column")
    if not required.issubset(header) or not set(header).issubset(allowed):
        raise ValueError("Unexpected or missing columns")
    edits = []
    for i, cells in enumerate(records, 2):
        if not any(s.strip() for s in cells):
            continue
        if len(cells) != len(header):
            raise ValueError(f"Wrong column count at record {i}")
        values = {k: s.strip() for k, s in zip(header, cells) if s.strip()}
        if operation != "import":
            changes = {k: values[k] for k in EDIT[operation] if k in values}
            if not changes:
                continue
            values = {"id": values.get("id", ""), **changes}
            if operation == "pictures":
                values["sku"] = cells[header.index("sku")].strip()
                values["expected_primary_id"] = cells[header.index("expected_primary_id")].strip()
            if operation == "inventory" and "store_id" in header:
                values["store_id"] = cells[header.index("store_id")].strip()
            old = {"inventory": "available_quantity", "prices": "price"}.get(operation)
            if old and old in header:
                values[old] = cells[header.index(old)].strip()
        edits.append(dict(record=i, values=values))
    if not edits:
        raise ValueError("No edits for this operation")
    return edits


def main():
    mode, *args = sys.argv[1:]
    if mode == "export":
        catalog(Path(args[0]), Path(args[1]))
    elif mode == "parse":
        rows = parse(args[0], sys.stdin.buffer.read().decode("utf-8-sig"))
        print(json.dumps(rows))
    elif mode == "prepare":
        # Compact a locally edited full catalog to the selected changes before dispatch.
        op, source, target = args
        rows = parse(op, Path(source).read_text(encoding="utf-8-sig"))
        headers = [k for k in (CREATE if op == "import" else HEADERS)
                   if any(k in r["values"] for r in rows)]
        with Path(target).open("x", encoding="utf-8-sig", newline="") as out:
            writer = csv.DictWriter(out, headers, delimiter=";")
            writer.writeheader()
            writer.writerows(r["values"] for r in rows)
    else:
        raise ValueError("Use export, parse or prepare")


if __name__ == "__main__":
    try:
        main()
    except (csv.Error, UnicodeError, StopIteration):
        sys.exit("Invalid UTF-8 CSV or quoting")
    except ValueError as error:
        sys.exit(str(error))
