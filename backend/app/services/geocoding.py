import requests
from fastapi import HTTPException

NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse"


def reverse_geocode(latitude: float, longitude: float):
    """Convert GPS coordinates into the most detailed available address."""

    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise HTTPException(
            status_code=400,
            detail="Invalid GPS coordinates."
        )

    try:
        response = requests.get(
            NOMINATIM_URL,
            params={
                "lat": latitude,
                "lon": longitude,
                "format": "geocodejson",
                "zoom": 18,
                "addressdetails": 1,
            },
            headers={
                "User-Agent": "CivicNetra/1.0"
            },
            timeout=8,
        )

        response.raise_for_status()
        data = response.json()

        # Try to obtain the most detailed address available
        features = data.get("features", [])

        address_parts = []

        if features:
            properties = features[0].get("properties", {})
            geocoding = properties.get("geocoding", {})

            for key in [
                "street",
                "housenumber",
                "locality",
                "district",
                "city",
                "postcode",
                "state",
                "country",
            ]:
                value = geocoding.get(key)
                if value:
                    address_parts.append(str(value))

        # Fallback to normal Nominatim reverse geocoding
        if not address_parts:
            response = requests.get(
                NOMINATIM_URL,
                params={
                    "lat": latitude,
                    "lon": longitude,
                    "format": "jsonv2",
                    "zoom": 18,
                    "addressdetails": 1,
                },
                headers={
                    "User-Agent": "CivicNetra/1.0"
                },
                timeout=8,
            )

            response.raise_for_status()
            data = response.json()
            address = data.get("address", {})

            address_parts = [
                address.get("road"),
                address.get("house_number"),
                address.get("neighbourhood"),
                address.get("suburb"),
                address.get("city_district"),
                address.get("city"),
                address.get("county"),
                address.get("state_district"),
                address.get("postcode"),
                address.get("state"),
                address.get("country"),
            ]

        # Remove empty and duplicate values
        address_parts = list(dict.fromkeys(
            str(part).strip()
            for part in address_parts
            if part and str(part).strip()
        ))

        detailed_address = ", ".join(address_parts)

        if not detailed_address:
            detailed_address = (
                f"GPS Location: {latitude:.7f}, {longitude:.7f}"
            )

        # Determine city
        city = (
            address.get("city")
            if "address" in locals()
            else ""
        ) or ""

        return {
            "address": detailed_address,
            "city": city,
            "latitude": latitude,
            "longitude": longitude,
            "exact_location": (
                f"{latitude:.7f}, {longitude:.7f}"
            ),
        }

    except requests.RequestException:
        return {
            "address": (
                f"GPS Location: "
                f"{latitude:.7f}, {longitude:.7f}"
            ),
            "city": "",
            "latitude": latitude,
            "longitude": longitude,
            "exact_location": (
                f"{latitude:.7f}, {longitude:.7f}"
            ),
        }