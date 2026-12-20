import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { AgentRecord, ParcelRecord } from '../types/postposten';

interface SwedenMapProps {
  packages: ParcelRecord[];
  agents?: AgentRecord[];
  selectedPackageId?: string | null;
  onSelectPackage?: (pkg: ParcelRecord) => void;
  showAgents?: boolean;
  pickMode?: boolean;
  pickedCoords?: { lat: number; lng: number } | null;
  onPickLocation?: (lat: number, lng: number) => void;
  heightClass?: string;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function makeParcelMarkerIcon(status: string, isSelected: boolean): L.DivIcon {
  const isProblem = status === 'Leveransproblem';
  const isDelivered = status === 'Levererat';
  const bg = isProblem ? '#DC2626' : isDelivered ? '#16A34A' : status === 'Registrerat' ? '#0B1220' : '#0052CC';
  const size = isSelected ? 34 : 26;
  const ring = isSelected ? '0 0 0 5px rgba(0,82,204,0.22)' : '0 3px 10px rgba(11,18,32,0.24)';

  return L.divIcon({
    className: 'pp-marker-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:3px solid #FFFFFF;box-shadow:${ring};display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:${isProblem ? '14px' : '11px'};font-weight:700;">${
      isProblem ? '!' : isDelivered ? '✓' : 'P'
    }</div>`,
  });
}

function makeEndpointIcon(kind: 'pickup' | 'delivery'): L.DivIcon {
  const isPickup = kind === 'pickup';
  return L.divIcon({
    className: 'pp-marker-icon',
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<div style="width:18px;height:18px;border-radius:${isPickup ? '4px' : '9999px'};background:#FFFFFF;border:3px solid ${
      isPickup ? '#0052CC' : '#0B1220'
    };box-shadow:0 2px 6px rgba(11,18,32,0.2);"></div>`,
  });
}

function makeAgentIcon(status: string): L.DivIcon {
  const bg = status === 'Aktiv' ? '#0B1220' : '#64748B';
  return L.divIcon({
    className: 'pp-marker-icon',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div style="width:22px;height:22px;border-radius:6px;background:${bg};border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(11,18,32,0.25);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:10px;font-weight:700;">O</div>`,
  });
}

export const SwedenMap: React.FC<SwedenMapProps> = ({
  packages,
  agents = [],
  selectedPackageId,
  onSelectPackage,
  showAgents = false,
  pickMode = false,
  pickedCoords = null,
  onPickLocation,
  heightClass = 'h-[440px]',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const onPickRef = useRef(onPickLocation);
  onPickRef.current = onPickLocation;
  const pickModeRef = useRef(pickMode);
  pickModeRef.current = pickMode;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [59.33, 15.6],
      zoom: 6,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (pickModeRef.current && onPickRef.current) {
        onPickRef.current(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      }
    });

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();

    const boundsPoints: L.LatLngExpression[] = [];

    // Draw selected package pickup & delivery endpoints and route line
    const selectedPkg = packages.find((p) => p.id === selectedPackageId);
    if (selectedPkg) {
      const routePts: L.LatLngExpression[] = [];
      if (typeof selectedPkg.pickupLat === 'number' && typeof selectedPkg.pickupLng === 'number') {
        routePts.push([selectedPkg.pickupLat, selectedPkg.pickupLng]);
        L.marker([selectedPkg.pickupLat, selectedPkg.pickupLng], { icon: makeEndpointIcon('pickup') })
          .bindPopup(
            `<div style="font-size:12px;line-height:1.45;">
              <div style="font-weight:700;color:#0052CC;">Upphämtningsplats</div>
              <div style="color:#0B1220;margin-top:2px;">${escapeHtml(selectedPkg.senderAddress)}</div>
              <div style="color:#475569;">${escapeHtml(selectedPkg.senderCity)}</div>
            </div>`
          )
          .addTo(group);
      }
      if (typeof selectedPkg.lastLat === 'number' && typeof selectedPkg.lastLng === 'number') {
        routePts.push([selectedPkg.lastLat, selectedPkg.lastLng]);
      }
      if (typeof selectedPkg.deliveryLat === 'number' && typeof selectedPkg.deliveryLng === 'number') {
        routePts.push([selectedPkg.deliveryLat, selectedPkg.deliveryLng]);
        L.marker([selectedPkg.deliveryLat, selectedPkg.deliveryLng], { icon: makeEndpointIcon('delivery') })
          .bindPopup(
            `<div style="font-size:12px;line-height:1.45;">
              <div style="font-weight:700;color:#0B1220;">Leveransadress</div>
              <div style="color:#0B1220;margin-top:2px;">${escapeHtml(selectedPkg.recipientAddress)}</div>
              <div style="color:#475569;">${escapeHtml(selectedPkg.recipientCity)}</div>
            </div>`
          )
          .addTo(group);
      }
      if (routePts.length >= 2) {
        L.polyline(routePts, {
          color: selectedPkg.status === 'Leveransproblem' ? '#DC2626' : '#0052CC',
          weight: 3,
          dashArray: '6, 8',
          opacity: 0.78,
        }).addTo(group);
      }
    }

    // Draw agents
    if (showAgents) {
      agents.forEach((ag) => {
        if (typeof ag.lat === 'number' && typeof ag.lng === 'number') {
          const pt: L.LatLngExpression = [ag.lat, ag.lng];
          boundsPoints.push(pt);
          L.marker(pt, { icon: makeAgentIcon(ag.status) })
            .bindPopup(
              `<div style="font-size:12px;line-height:1.45;min-width:170px;">
                <div style="font-weight:700;color:#0B1220;">${escapeHtml(ag.name)}</div>
                <div style="color:#475569;margin-top:2px;">${escapeHtml(ag.address)}, ${escapeHtml(ag.city)}</div>
                <div style="color:#475569;margin-top:2px;">${escapeHtml(ag.openingHours)}</div>
                <div style="font-weight:600;color:${ag.status === 'Aktiv' ? '#16A34A' : '#64748B'};margin-top:4px;">Ombud: ${escapeHtml(ag.status)}</div>
              </div>`
            )
            .addTo(group);
        }
      });
    }

    // Draw parcel last registered positions
    packages.forEach((pkg) => {
      if (typeof pkg.lastLat === 'number' && typeof pkg.lastLng === 'number') {
        const pt: L.LatLngExpression = [pkg.lastLat, pkg.lastLng];
        boundsPoints.push(pt);
        const marker = L.marker(pt, {
          icon: makeParcelMarkerIcon(pkg.status, pkg.id === selectedPackageId),
        }).bindPopup(
          `<div style="font-size:12px;line-height:1.45;min-width:200px;">
            <div style="font-family:'JetBrains Mono',monospace;font-weight:600;color:#0B1220;">${escapeHtml(pkg.trackingNumber)}</div>
            <div style="font-weight:700;color:${
              pkg.status === 'Leveransproblem' ? '#DC2626' : pkg.status === 'Levererat' ? '#16A34A' : '#0052CC'
            };margin-top:2px;">${escapeHtml(pkg.status)}</div>
            <div style="color:#334155;margin-top:4px;">${escapeHtml(pkg.lastLocationLabel)}</div>
            <div style="color:#64748B;margin-top:2px;">Källa: ${escapeHtml(pkg.lastPositionSource)}</div>
            <div style="color:#475569;margin-top:4px;">Chaufför: ${escapeHtml(pkg.assignedDriverName || 'Ej tilldelad')}</div>
            <div style="color:#475569;">Rutt: ${escapeHtml(pkg.senderCity)} → ${escapeHtml(pkg.recipientCity)}</div>
          </div>`
        );
        marker.on('click', () => {
          onSelectPackage?.(pkg);
        });
        marker.addTo(group);
      }
    });

    // Picked manual coordinates marker
    if (pickedCoords) {
      L.circleMarker([pickedCoords.lat, pickedCoords.lng], {
        radius: 10,
        color: '#DC2626',
        weight: 3,
        fillColor: '#DC2626',
        fillOpacity: 0.25,
      })
        .bindPopup(`<div style="font-size:12px;font-weight:600;">Vald manuell punkt<br/>${pickedCoords.lat}, ${pickedCoords.lng}</div>`)
        .addTo(group);
    }

    if (selectedPkg && typeof selectedPkg.lastLat === 'number' && typeof selectedPkg.lastLng === 'number') {
      const selBounds: L.LatLngExpression[] = [[selectedPkg.lastLat, selectedPkg.lastLng]];
      if (typeof selectedPkg.pickupLat === 'number' && typeof selectedPkg.pickupLng === 'number') {
        selBounds.push([selectedPkg.pickupLat, selectedPkg.pickupLng]);
      }
      if (typeof selectedPkg.deliveryLat === 'number' && typeof selectedPkg.deliveryLng === 'number') {
        selBounds.push([selectedPkg.deliveryLat, selectedPkg.deliveryLng]);
      }
      if (selBounds.length > 1) {
        map.fitBounds(L.latLngBounds(selBounds), { padding: [48, 48], maxZoom: 12 });
      } else {
        map.setView(selBounds[0], 11);
      }
    } else if (boundsPoints.length > 0 && !pickMode) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [40, 40], maxZoom: 11 });
    }
  }, [packages, agents, selectedPackageId, showAgents, pickMode, pickedCoords, onSelectPackage]);

  return (
    <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 bg-[#E8EFF7]`}>
      <div
        ref={containerRef}
        className={`w-full h-full ${pickMode ? 'cursor-crosshair' : ''}`}
      />
      {pickMode && (
        <div className="absolute top-3 left-3 z-20 bg-[#0B1220] text-white text-xs font-medium px-3 py-1.5 rounded-lg shadow-sm pointer-events-none">
          Klicka på kartan för att välja ny position
        </div>
      )}
    </div>
  );
};
