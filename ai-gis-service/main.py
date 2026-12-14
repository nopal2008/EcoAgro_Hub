import math
import os
from typing import Any
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from pydantic import BaseModel
from shapely.geometry import Polygon, mapping, shape

app = FastAPI(title="EcoAgro Hub AI & GIS Engine", version="1.0.0")

INTERNAL_KEY = os.getenv("AI_GIS_INTERNAL_KEY", "ecoagro-secret-key-2026")


def verify_key(x_internal_key: str | None):
    if x_internal_key != INTERNAL_KEY:
        raise HTTPException(status_code=401, detail="Unauthorized internal key")


class CandidatePlot(BaseModel):
    plot_id: int
    plot_name: str
    geojson: dict[str, Any]  # GeoJSON Polygon dari kolom JSON MySQL


class SporeConeRequest(BaseModel):
    origin_lat: float
    origin_lng: float
    wind_bearing_deg: float  # Arah tujuan angin (0=Utara, 90=Timur, 180=Selatan, 270=Barat)
    radius_meters: float = 500.0
    spread_angle_deg: float = 30.0
    candidate_plots: list[CandidatePlot] = []


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "ecoagro-ai-gis"}


@app.post("/gis/spore-cone")
def generate_spore_cone(
    req: SporeConeRequest, x_internal_key: str | None = Header(default=None)
):
    verify_key(x_internal_key)

    earth_radius = 6378137.0
    lat_rad = math.radians(req.origin_lat)
    d_lat = (req.radius_meters / earth_radius) * (180.0 / math.pi)
    d_lng = d_lat / math.cos(lat_rad)

    points = [(req.origin_lng, req.origin_lat)]
    start_angle = req.wind_bearing_deg - req.spread_angle_deg
    end_angle = req.wind_bearing_deg + req.spread_angle_deg

    steps = 12
    for i in range(steps + 1):
        angle_deg = start_angle + (end_angle - start_angle) * (i / steps)
        angle_rad = math.radians(angle_deg)
        p_lat = req.origin_lat + d_lat * math.cos(angle_rad)
        p_lng = req.origin_lng + d_lng * math.sin(angle_rad)
        points.append((round(p_lng, 6), round(p_lat, 6)))

    points.append((req.origin_lng, req.origin_lat))
    cone_polygon = Polygon(points)

    # Cek irisan dengan blok tetangga yang dikirim dari MySQL Laravel
    affected_plots = []
    for plot in req.candidate_plots:
        try:
            neighbor_geom = shape(plot.geojson)
            if cone_polygon.intersects(neighbor_geom):
                affected_plots.append({
                    "plot_id": plot.plot_id,
                    "plot_name": plot.plot_name,
                })
        except Exception:
            continue

    return {
        "cone_geojson": mapping(cone_polygon),
        "radius_meters": req.radius_meters,
        "affected_count": len(affected_plots),
        "affected_plots": affected_plots,
    }


@app.post("/ai/diagnose-leaf")
async def diagnose_leaf(
    image: UploadFile = File(...), x_internal_key: str | None = Header(default=None)
):
    verify_key(x_internal_key)
    content = await image.read()

    # Placeholder inferensi sebelum model ONNX PlantVillage dimasukkan
    return {
        "filename": image.filename,
        "size_bytes": len(content),
        "diagnosis": "Hawar Daun Jagung (Northern Corn Leaf Blight)",
        "confidence": 0.942,
        "severity": "medium",
        "recommended_active_ingredient": "Fungisida berbahan aktif Azoksistrobin / Mankozeb",
        "requires_agronomist_validation": True,
    }