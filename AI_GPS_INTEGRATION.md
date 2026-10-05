# CivicNetra AI + GPS Backend Integration

## 1. Add the trained model
Copy the `best.pt` downloaded from Kaggle into:

`backend/models/best.pt`

Do not rename it.

## 2. Install backend packages
From the `backend` folder:

```powershell
pip install -r requirements.txt
```

If your existing CPU PyTorch environment is already working, keep it. The model can run on CPU for local testing.

## 3. What was added
- `app/services/ai_detection.py`: loads `best.pt` and detects the four trained classes:
  - Pothole
  - Damaged Road
  - Manhole
  - Garbage
- `app/services/geocoding.py`: converts GPS latitude/longitude to a readable address using OpenStreetMap Nominatim.
- `POST /complaints/analyze`: accepts an image + GPS coordinates and returns AI detection, confidence, priority, address and city.

## 4. GPS flow
The browser/mobile device obtains the user's current GPS coordinates. The frontend sends:

- `file`
- `latitude`
- `longitude`

to `/complaints/analyze`.

The backend reverse-geocodes those coordinates and returns the location. The complaint is then created using those returned values.

Example: if the user is near KPHB, the complaint address is filled from the GPS position rather than from the old hard-coded location list.

## 5. Important
GPS permission is controlled by the browser/device. The backend cannot turn GPS on by itself. The frontend must call `navigator.geolocation.getCurrentPosition(...)` and send the coordinates.

For production, use HTTPS because browsers normally require a secure context for geolocation.
