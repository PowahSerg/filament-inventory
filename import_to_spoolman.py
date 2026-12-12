#!/usr/bin/env python3
"""Import spools.json into a running Spoolman instance via its REST API."""

import argparse
import json
import re
import urllib.error
import urllib.request


def api_request(base_url, path, method="GET", payload=None):
    url = f"{base_url.rstrip('/')}/api/v1{path}"
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=15) as resp:
        return json.loads(resp.read().decode("utf-8"))


def parse_temp(value):
    if not value:
        return None
    m = re.search(r"\d+", str(value))
    return int(m.group(0)) if m else None


def main():
    parser = argparse.ArgumentParser(description="Migrate spools.json into Spoolman")
    parser.add_argument("--url", default="http://192.168.1.126:7912", help="Spoolman base URL")
    parser.add_argument("--file", default="spools.json", help="Path to spools.json")
    parser.add_argument("--dry-run", action="store_true", help="Print actions without writing to Spoolman")
    args = parser.parse_args()

    with open(args.file, encoding="utf-8") as f:
        spools = json.load(f).get("spools", [])

    if args.dry_run:
        print(f"Dry run: would import {len(spools)} spools to {args.url}")
        for s in spools:
            print(f"  - {s.get('brand')} | {s.get('material')} | {s.get('colorName')} | {s.get('remainingGrams')}g/{s.get('totalGrams')}g")
        return

    vendors = {v["name"].lower(): v for v in api_request(args.url, "/vendor")}
    filaments = api_request(args.url, "/filament")

    def get_or_create_vendor(name):
        key = (name or "Generic").strip()
        if key.lower() in vendors:
            return vendors[key.lower()]["id"]
        created = api_request(args.url, "/vendor", "POST", {"name": key})
        vendors[key.lower()] = created
        return created["id"]

    def get_or_create_filament(s, vendor_id):
        ext_id = s.get("spoolmanId")
        color_hex = (s.get("colorHex") or "").lstrip("#") or None
        for f in filaments:
            if ext_id and f.get("external_id") == ext_id:
                return f["id"]
            if (
                f.get("vendor", {}).get("id") == vendor_id
                and (f.get("name") or "").lower() == (s.get("colorName") or "").lower()
                and (f.get("material") or "").lower() == (s.get("material") or "").lower()
            ):
                return f["id"]

        payload = {
            "name": s.get("colorName") or "Unnamed",
            "vendor_id": vendor_id,
            "material": s.get("material") or "PLA",
            "density": 1.24,
            "diameter": 1.75,
            "weight": s.get("totalGrams") or 1000,
            "spool_weight": s.get("emptySpoolGrams"),
            "color_hex": color_hex,
            "settings_extruder_temp": parse_temp(s.get("nozzleTemp")),
            "settings_bed_temp": parse_temp(s.get("bedTemp")),
            "external_id": ext_id,
        }
        payload = {k: v for k, v in payload.items() if v is not None}
        created = api_request(args.url, "/filament", "POST", payload)
        filaments.append(created)
        return created["id"]

    for s in spools:
        vendor_id = get_or_create_vendor(s.get("brand"))
        filament_id = get_or_create_filament(s, vendor_id)
        spool_payload = {
            "filament_id": filament_id,
            "remaining_weight": s.get("remainingGrams") or 0,
            "initial_weight": s.get("totalGrams") or 1000,
            "spool_weight": s.get("emptySpoolGrams"),
            "location": s.get("location") or None,
            "comment": s.get("notes") or None,
        }
        spool_payload = {k: v for k, v in spool_payload.items() if v is not None}
        api_request(args.url, "/spool", "POST", spool_payload)
        print(f"Imported: {s.get('brand')} {s.get('colorName')} ({s.get('remainingGrams')}g)")

    print(f"Done! Imported {len(spools)} spools into Spoolman at {args.url}.")


if __name__ == "__main__":
    main()
