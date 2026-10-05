import { useEffect, useState } from "react";
import { AdminLayout } from "./AdminLayout";
import { PRIORITY_COLORS, CATEGORY_ICONS } from "../../data/mockData";
import {
  MapPin,
  Flame,
  AlertTriangle,
  Loader2,
} from "lucide-react";
import { apiClient } from "../../../api/client";

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
} from "react-leaflet";

import L from "leaflet";
import "leaflet/dist/leaflet.css";

// --------------------------------------------------
// Leaflet marker icon fix
// --------------------------------------------------

const DefaultIcon = L.icon({
  iconUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

L.Marker.prototype.options.icon = DefaultIcon;

// --------------------------------------------------
// Map styles
// --------------------------------------------------

const MAP_CONTAINER_STYLE = {
  width: "100%",
  height: "500px",
};

// --------------------------------------------------
// City centers
// --------------------------------------------------

const CITY_CENTERS: Record<
  string,
  { lat: number; lng: number }
> = {
  Bangalore: {
    lat: 12.9716,
    lng: 77.5946,
  },

  Chennai: {
    lat: 13.0827,
    lng: 80.2707,
  },

  Hyderabad: {
    lat: 17.385,
    lng: 78.4867,
  },

  Mumbai: {
    lat: 19.076,
    lng: 72.8777,
  },

  Delhi: {
    lat: 28.6139,
    lng: 77.209,
  },
};

// --------------------------------------------------
// Map view controller
// --------------------------------------------------
// This makes the map move when the selected city changes.

function MapViewController({
  center,
}: {
  center: { lat: number; lng: number };
}) {
  const map = useMap();

  useEffect(() => {
    map.setView([center.lat, center.lng], 13);
  }, [map, center]);

  return null;
}

// --------------------------------------------------
// Map Canvas
// --------------------------------------------------

function MapCanvas({
  city,
  complaints,
}: {
  city: string;
  complaints: any[];
}) {
  const [selectedComplaint, setSelectedComplaint] =
    useState<any | null>(null);

  const center =
    CITY_CENTERS[city] || CITY_CENTERS.Bangalore;

  // Only show complaints belonging to selected city
  // and having valid coordinates.
  const relevantComplaints = complaints.filter(
    (complaint) =>
      complaint.city === city &&
      Number.isFinite(Number(complaint.lat)) &&
      Number.isFinite(Number(complaint.lng)) &&
      Number(complaint.lat) !== 0 &&
      Number(complaint.lng) !== 0
  );

  return (
    <div
      style={MAP_CONTAINER_STYLE}
      className="rounded-lg overflow-hidden border border-border"
    >
      <MapContainer
        center={[center.lat, center.lng]}
        zoom={13}
        style={{
          width: "100%",
          height: "100%",
        }}
        scrollWheelZoom={true}
      >
        {/* OpenStreetMap tiles */}
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Move map when city changes */}
        <MapViewController center={center} />

        {/* Complaint markers */}
        {relevantComplaints.map((complaint) => {
          const lat = Number(complaint.lat);
          const lng = Number(complaint.lng);

          return (
            <Marker
              key={complaint.id}
              position={[lat, lng]}
              eventHandlers={{
                click: () => {
                  setSelectedComplaint(complaint);
                },
              }}
            >
              <Popup>
                <div className="min-w-[200px]">
                  <h3 className="font-semibold text-gray-900">
                    {complaint.title}
                  </h3>

                  <p className="text-sm text-gray-600 mt-1">
                    {complaint.category}
                  </p>

                  <p className="text-sm mt-1">
                    <strong>Priority:</strong>{" "}
                    {complaint.priority}
                  </p>

                  <p className="text-sm">
                    <strong>Status:</strong>{" "}
                    {complaint.status}
                  </p>

                  <p className="text-sm text-gray-600 mt-1">
                    {complaint.area}
                  </p>
                </div>
              </Popup>
            </Marker>
          );
        })}

        {/* Selected complaint popup */}
        {selectedComplaint && (
          <Marker
            position={[
              Number(selectedComplaint.lat),
              Number(selectedComplaint.lng),
            ]}
            opacity={0}
            eventHandlers={{
              click: () => {
                setSelectedComplaint(null);
              },
            }}
          >
            <Popup
              eventHandlers={{
                remove: () => {
                  setSelectedComplaint(null);
                },
              }}
            >
              <div className="min-w-[200px]">
                <h3 className="font-semibold text-gray-900">
                  {selectedComplaint.title}
                </h3>

                <p className="text-sm text-gray-600 mt-1">
                  {selectedComplaint.category}
                </p>

                <p className="text-sm mt-1">
                  <strong>Priority:</strong>{" "}
                  {selectedComplaint.priority}
                </p>

                <p className="text-sm">
                  <strong>Status:</strong>{" "}
                  {selectedComplaint.status}
                </p>

                <p className="text-sm text-gray-600 mt-1">
                  {selectedComplaint.area}
                </p>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>

      {/* Empty state */}
      {relevantComplaints.length === 0 && (
        <div className="absolute pointer-events-none mt-[-500px] w-full h-[500px] flex items-center justify-center">
          <div className="bg-white/90 rounded-lg px-4 py-3 shadow-md">
            <p className="text-sm text-gray-600">
              No complaints with valid locations in{" "}
              {city}.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// --------------------------------------------------
// Admin Map Page
// --------------------------------------------------

export function AdminMap() {
  const [selectedCity, setSelectedCity] =
    useState("Bangalore");

  const [allComplaints, setAllComplaints] =
    useState<any[]>([]);

  const [isLoading, setIsLoading] =
    useState(true);

  // ------------------------------------------------
  // Fetch complaints
  // ------------------------------------------------

  useEffect(() => {
    apiClient
      .get("/admin/complaints")
      .then((res) => {
        const mapped = res.data.map((c: any) => ({
          id: c.id,
          title: c.title,
          category: c.issue_type,
          priority: c.priority,
          status: c.status || "Submitted",
          location: c.address || "",
          city: c.city || "",
          area:
            c.area ||
            c.address ||
            "Unknown",
          lat: Number(c.latitude) || 0,
          lng: Number(c.longitude) || 0,
        }));

        setAllComplaints(mapped);
      })
      .catch((error) => {
        console.error(
          "Failed to load complaints:",
          error
        );
      })
      .finally(() => {
        setIsLoading(false);
      });
  }, []);

  // ------------------------------------------------
  // City complaints
  // ------------------------------------------------

  const cityComplaints =
    allComplaints.filter(
      (c) => c.city === selectedCity
    );

  // ------------------------------------------------
  // Statistics
  // ------------------------------------------------

  const criticalCount =
    cityComplaints.filter(
      (c) => c.priority === "Critical"
    ).length;

  const unresolvedCount =
    cityComplaints.filter(
      (c) => c.status !== "Resolved"
    ).length;

  const resolvedCount =
    cityComplaints.filter(
      (c) => c.status === "Resolved"
    ).length;

  const inProgressCount =
    cityComplaints.filter(
      (c) => c.status === "In Progress"
    ).length;

  // ------------------------------------------------
  // Loading screen
  // ------------------------------------------------

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />

            <p className="text-muted-foreground">
              Loading complaints...
            </p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  // ------------------------------------------------
  // Main page
  // ------------------------------------------------

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            Hotspot Map
          </h1>

          <p className="text-muted-foreground mt-1">
            Visualize complaint density and identify
            infrastructure hotspots.
          </p>
        </div>

        {/* City Selector */}
        <div className="flex gap-2 mb-6 flex-wrap">
          {Object.keys(CITY_CENTERS).map(
            (city) => (
              <button
                key={city}
                onClick={() =>
                  setSelectedCity(city)
                }
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  selectedCity === city
                    ? "bg-primary text-primary-foreground"
                    : "bg-card border border-border text-foreground hover:bg-secondary"
                }`}
              >
                {city}
              </button>
            )
          )}
        </div>

        {/* Main Grid */}
        <div className="grid lg:grid-cols-4 gap-6">
          {/* Map */}
          <div className="lg:col-span-3 bg-card border border-border rounded-xl p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-foreground flex items-center gap-2">
                <MapPin className="w-4 h-4 text-accent" />

                {selectedCity} — Complaint Map
              </h2>

              <div className="flex items-center gap-3 text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="w-3 h-3 rounded-full bg-destructive inline-block" />

                  {criticalCount} Critical
                </span>

                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <span className="w-3 h-3 rounded-full bg-amber-400 inline-block" />

                  {unresolvedCount} Unresolved
                </span>
              </div>
            </div>

            <MapCanvas
              city={selectedCity}
              complaints={allComplaints}
            />
          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* City Stats */}
            <div className="bg-card border border-border rounded-xl p-4">
              <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-500" />

                {selectedCity} Stats
              </h3>

              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    Total Complaints
                  </span>

                  <span className="font-medium text-foreground">
                    {cityComplaints.length}
                  </span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    Critical
                  </span>

                  <span className="font-medium text-destructive">
                    {criticalCount}
                  </span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    Resolved
                  </span>

                  <span className="font-medium text-green-600">
                    {resolvedCount}
                  </span>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">
                    In Progress
                  </span>

                  <span className="font-medium text-amber-600">
                    {inProgressCount}
                  </span>
                </div>
              </div>
            </div>

            {/* Top Complaint Areas */}
            <div className="bg-card border border-border rounded-xl p-4">
              <h3 className="font-semibold text-foreground mb-3 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />

                Top Complaint Areas
              </h3>

              <div className="space-y-2">
                {cityComplaints
                  .slice(0, 5)
                  .map((c) => (
                    <div
                      key={c.id}
                      className="p-2.5 rounded-lg bg-secondary/30 hover:bg-secondary/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start gap-2">
                        <span className="text-sm">
                          {CATEGORY_ICONS[
                            c.category as keyof typeof CATEGORY_ICONS
                          ] || "📝"}
                        </span>

                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-foreground truncate">
                            {c.area}
                          </p>

                          <p className="text-xs text-muted-foreground">
                            {c.category}
                          </p>
                        </div>

                        <span
                          className={`text-xs px-1.5 py-0.5 rounded-full flex-shrink-0 ${
                            PRIORITY_COLORS[
                              c.priority as keyof typeof PRIORITY_COLORS
                            ] ||
                            "bg-gray-100 text-gray-800"
                          }`}
                        >
                          {c.priority}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            </div>

            {/* Category Breakdown */}
            <div className="bg-card border border-border rounded-xl p-4">
              <h3 className="font-semibold text-foreground mb-3">
                Category Breakdown
              </h3>

              {(
                [
                  "Pothole",
                  "Garbage",
                  "Broken Streetlight",
                  "Waterlogging",
                  "Fallen Tree",
                  "Damaged Road",
                ] as const
              ).map((cat) => {
                const count =
                  cityComplaints.filter(
                    (c) => c.category === cat
                  ).length;

                if (count === 0) {
                  return null;
                }

                const percentage =
                  cityComplaints.length > 0
                    ? (count /
                        cityComplaints.length) *
                      100
                    : 0;

                return (
                  <div
                    key={cat}
                    className="flex items-center gap-2 mb-2"
                  >
                    <span className="text-sm">
                      {CATEGORY_ICONS[cat]}
                    </span>

                    <div className="flex-1">
                      <div className="flex justify-between text-xs mb-0.5">
                        <span className="text-muted-foreground">
                          {cat}
                        </span>

                        <span className="font-medium text-foreground">
                          {count}
                        </span>
                      </div>

                      <div className="h-1.5 bg-border rounded-full overflow-hidden">
                        <div
                          className="h-full bg-accent rounded-full"
                          style={{
                            width: `${percentage}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}