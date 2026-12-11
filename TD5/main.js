import * as THREE from 'three';

// this keeps the demo separate from my real location
const $ = id => document.getElementById(id);
const rad = Math.PI / 180;
const origin = { lat: 43.615, lon: 7.071 };
let position = { ...origin };
let heading = 0, shownHeading = 0, live = false, touring = false;
let watchId = null, stream = null, sensorReady = false;
let selected = 0, lastTime = 0, elapsed = 0, toastTimer;
let targets = [], targetMarkers = [], map, userMarker, accuracyCircle, route;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const checked = new Set();
const colors = [0xc6ff6b, 0x62e8db, 0xffb779];

function toast(message) {
    $('toast').textContent = message;
    $('toast').classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 5000);
}

// this measures the straight-line distance and compass bearing
function measure(a, b) {
    const p1 = a.lat * rad, p2 = b.lat * rad;
    const dl = (b.lon - a.lon) * rad, dp = p2 - p1;
    const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    const distance = 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(Math.max(0, 1 - h)));
    const bearing = (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / rad + 360) % 360;
    return { distance, bearing };
}
function offset(north, east) {
    return { lat: position.lat + north / 111320, lon: position.lon + east / (111320 * Math.cos(position.lat * rad)) };
}
function makeTargets() {
    checked.clear();
    selected = 0;
    targets = [
        { name: 'North beacon', ...offset(160, 35) },
        { name: 'East outpost', ...offset(-65, 230) },
        { name: 'West signal', ...offset(80, -190) }
    ];
    refreshMarkers();
}

// this creates the interactive map
try {
    map = L.map('map', { zoomControl: false }).setView([position.lat, position.lon], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    userMarker = L.circleMarker([position.lat, position.lon], { radius: 5, color: '#ffffff', weight: 2, fillColor: '#62e8db', fillOpacity: 1 }).addTo(map);
    accuracyCircle = L.circle([position.lat, position.lon], { radius: 0, color: '#62e8db', weight: 1, fillOpacity: .05 }).addTo(map);
    route = L.polyline([], { color: '#c6ff6b', weight: 2, dashArray: '5 7' }).addTo(map);
    map.on('click', event => {
        targets[selected] = { name: 'Dropped pin', lat: event.latlng.lat, lon: event.latlng.lng };
        checked.delete(selected);
        refreshMarkers();
        toast('Destination updated. Follow the highlighted signal.');
    });
    $('center-map').onclick = () => map.setView([position.lat, position.lon], 16);
} catch (error) {
    $('map').textContent = 'Map unavailable. Check your internet connection.';
    console.warn('map unavailable', error);
}
function refreshMarkers() {
    if (!map) return;
    targetMarkers.forEach(marker => marker.remove());
    targetMarkers = targets.map((target, i) => L.circleMarker([target.lat, target.lon], {
        radius: i === selected ? 8 : 5, color: '#' + colors[i].toString(16), weight: 2,
        fillColor: '#' + colors[i].toString(16), fillOpacity: i === selected ? .8 : .25
    }).addTo(map).bindTooltip(target.name).on('click', () => { selected = i; refreshMarkers(); }));
}
makeTargets();

// this builds the floating compass and its beacons
let renderer, scene, camera, compass, stars, sweep;
const beacons = [];
try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize($('scene').clientWidth, $('scene').clientHeight);
    $('scene').appendChild(renderer.domElement);
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(45, $('scene').clientWidth / $('scene').clientHeight, .1, 150);
    camera.position.set(0, 8, 15);
    scene.add(new THREE.AmbientLight(0xc9ffe0, 2));
    const light = new THREE.PointLight(0xc6ff6b, 80);
    light.position.set(0, 5, 3);
    scene.add(light);
    compass = new THREE.Group();
    compass.position.set(0, -.5, 0);
    scene.add(compass);
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0xc6ff6b, transparent: true, opacity: .5 });
    function ring(radius, opacity, height = 0) {
        const points = [];
        for (let i = 0; i <= 160; i++) points.push(new THREE.Vector3(Math.sin(i / 160 * Math.PI * 2) * radius, height, Math.cos(i / 160 * Math.PI * 2) * radius));
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), new THREE.LineBasicMaterial({ color: 0x83bba4, transparent: true, opacity }));
        compass.add(line);
    }
    ring(4.5, .7); ring(4.65, .25); ring(3.9, .18); ring(2.4, .18); ring(1.35, .2); ring(5.3, .1);
    // this sweeps a light across the compass like a radar
    sweep = new THREE.Mesh(new THREE.CircleGeometry(4.45, 64, 0, Math.PI / 5), new THREE.MeshBasicMaterial({ color: 0xc6ff6b, transparent: true, opacity: .045, side: THREE.DoubleSide, depthWrite: false }));
    sweep.rotation.x = -Math.PI / 2; sweep.position.y = .015; compass.add(sweep);
    const disk = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, .035, 96), new THREE.MeshBasicMaterial({ color: 0x0c2b21, transparent: true, opacity: .65 }));
    disk.position.y = -.05;
    compass.add(disk);
    for (let i = 0; i < 72; i++) {
        const a = i * 5 * rad, major = i % 6 === 0;
        const points = [new THREE.Vector3(Math.sin(a) * (major ? 4.05 : 4.3), .02, -Math.cos(a) * (major ? 4.05 : 4.3)), new THREE.Vector3(Math.sin(a) * 4.5, .02, -Math.cos(a) * 4.5)];
        compass.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial));
    }
    // this draws the compass letters without downloading images
    ['N', 'E', 'S', 'W'].forEach((letter, i) => {
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 128;
        const context = canvas.getContext('2d');
        context.fillStyle = i === 0 ? '#c6ff6b' : '#7b9b8c';
        context.font = '500 74px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle'; context.fillText(letter, 64, 64);
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(canvas), transparent: true, depthTest: false }));
        sprite.position.set(Math.sin(i * Math.PI / 2) * 5, .1, -Math.cos(i * Math.PI / 2) * 5);
        sprite.scale.set(.65, .65, .65); compass.add(sprite);
    });
    const needle = new THREE.Mesh(new THREE.ConeGeometry(.3, 1.7, 3), new THREE.MeshBasicMaterial({ color: 0xc6ff6b }));
    needle.rotation.x = -Math.PI / 2; needle.position.set(0, .13, -.7); compass.add(needle);
    const southNeedle = new THREE.Mesh(new THREE.ConeGeometry(.3, 1.3, 3), new THREE.MeshBasicMaterial({ color: 0x426e5b }));
    southNeedle.rotation.x = Math.PI / 2; southNeedle.position.set(0, .13, .6); compass.add(southNeedle);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(.12, 16, 16), new THREE.MeshBasicMaterial({ color: 0xeeffce }));
    hub.position.y = .2; compass.add(hub);
    for (let i = 0; i < 3; i++) {
        const group = new THREE.Group();
        const material = new THREE.MeshStandardMaterial({ color: colors[i], emissive: colors[i], emissiveIntensity: .65, metalness: .4, roughness: .25 });
        const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(.32), material);
        crystal.position.y = 1.4; group.add(crystal);
        const halo = new THREE.Mesh(new THREE.TorusGeometry(.55, .012, 8, 64), new THREE.MeshBasicMaterial({ color: colors[i] }));
        halo.rotation.x = Math.PI / 2; halo.position.y = .05; group.add(halo);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, 1.25, 8), new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: .4 }));
        beam.position.y = .7; group.add(beam);
        compass.add(group); beacons.push(group);
    }
    const points = [];
    // this adds a quiet field of particles around the compass
    for (let i = 0; i < 500; i++) points.push((Math.random() - .5) * 45, (Math.random() - .5) * 20, (Math.random() - .5) * 35);
    stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3)), new THREE.PointsMaterial({ size: .025, color: 0x9fe5bb, transparent: true, opacity: .45 }));
    scene.add(stars);
    camera.lookAt(0, 0, 0);
} catch (error) {
    $('scene-state').textContent = '3D UNAVAILABLE · MAP AND RADAR STILL WORK';
    toast('WebGL is unavailable. You can still use the map and radar.');
    console.warn('3d unavailable', error);
}

for (let i = -36; i <= 72; i++) {
    const mark = document.createElement('span');
    const angle = ((i * 15) % 360 + 360) % 360;
    mark.textContent = ['N', 'E', 'S', 'W'][angle / 90] || angle;
    $('compass-track').appendChild(mark);
}

// this lets me look around with a mouse or a finger
let dragging = false, lastX = 0;
$('scene').addEventListener('pointerdown', event => {
    if (sensorReady && live) return;
    dragging = true; lastX = event.clientX;
    $('scene').setPointerCapture(event.pointerId);
});
$('scene').addEventListener('pointermove', event => {
    if (!dragging) return;
    touring = false; $('demo').textContent = '▶ Auto tour';
    heading = (heading - (event.clientX - lastX) * .35 + 360) % 360;
    lastX = event.clientX;
});
$('scene').addEventListener('pointerup', () => dragging = false);
$('scene').addEventListener('pointercancel', () => dragging = false);
window.addEventListener('keydown', event => {
    if (['INPUT', 'BUTTON', 'TEXTAREA'].includes(document.activeElement.tagName) || $('guide').open) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        if (live && sensorReady) return;
        heading = (heading + (event.key === 'ArrowLeft' ? -5 : 5) + 360) % 360;
    }
});
$('next').onclick = () => { selected = (selected + 1) % targets.length; refreshMarkers(); };
$('help').onclick = () => $('guide').showModal();
$('close-help').onclick = () => $('guide').close();
$('arrive').onclick = () => {
    if (measure(position, targets[selected]).distance > 25) return;
    checked.add(selected);
    toast((live ? 'Destination reached! ' : 'Demo check-in! ') + checked.size + ' / 3 signals explored.');
};
$('demo').onclick = () => {
    if (live) { stopLive(); position = { ...origin }; makeTargets(); map?.setView([position.lat, position.lon], 15); }
    touring = !touring;
    $('demo').textContent = touring ? 'Ⅱ Pause tour' : '▶ Auto tour';
    $('mode').textContent = '● DEMO · SOPHIA';
    $('session-title').textContent = 'Explore without limits';
    $('session-detail').textContent = touring ? 'Simulated movement · automatic heading' : 'Demo location · no permissions needed';
};

// this uses a real compass heading when the phone provides one
function orientation(event) {
    if (!live) return;
    if (Number.isFinite(event.webkitCompassHeading) && event.webkitCompassAccuracy >= 0) {
        heading = event.webkitCompassHeading;
    } else if (event.absolute && event.alpha !== null) {
        heading = (360 - event.alpha + (screen.orientation?.angle || 0)) % 360;
    } else return;
    sensorReady = true;
    $('sensor').textContent = 'COMPASS CONNECTED';
}
window.addEventListener('deviceorientation', orientation);
window.addEventListener('deviceorientationabsolute', orientation);
function stopLive() {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    watchId = null; live = false; sensorReady = false;
    stream?.getTracks().forEach(track => track.stop()); stream = null;
    $('camera').srcObject = null; $('camera').style.display = 'none';
    document.body.classList.remove('camera-on');
    $('camera-toggle').hidden = true; $('camera-toggle').textContent = 'Camera on';
    $('connect').textContent = '⌖ Connect my phone'; $('connect').disabled = false;
    $('accuracy').textContent = 'SIMULATED'; $('sensor').textContent = 'DRAG TO ROTATE';
    accuracyCircle?.setRadius(0);
}
$('connect').onclick = async () => {
    if (live) { toast('GPS is connected. Enable the camera or choose a destination.'); return; }
    if (!navigator.geolocation) { toast('Geolocation is not supported in this browser.'); return; }
    // this asks for iphone permission inside the button click
    const permission = typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function'
        ? DeviceOrientationEvent.requestPermission().catch(() => 'denied') : Promise.resolve('default');
    $('connect').disabled = true; $('connect').textContent = 'Locating…';
    const allowed = await permission;
    live = true; touring = false;
    let first = true;
    watchId = navigator.geolocation.watchPosition(result => {
        position = { lat: result.coords.latitude, lon: result.coords.longitude };
        $('accuracy').textContent = '± ' + Math.round(result.coords.accuracy) + ' M';
        accuracyCircle?.setLatLng([position.lat, position.lon]).setRadius(result.coords.accuracy);
        if (first) {
            makeTargets(); map?.setView([position.lat, position.lon], 16); first = false;
            toast('GPS connected. The three beacons are placed near your starting position.');
        }
        $('mode').textContent = '● LIVE · GPS';
        $('connect').textContent = '✓ GPS connected'; $('connect').disabled = false;
        $('camera-toggle').hidden = false;
        $('demo').textContent = '↺ Demo mode';
        $('session-title').textContent = 'Your location. Your direction.';
        $('session-detail').textContent = 'Live GPS · straight-line navigation';
        if (!sensorReady) $('sensor').textContent = allowed === 'denied' ? 'DENIED · DRAG VIEW' : 'NO COMPASS · DRAG';
    }, error => {
        if (!first) {
            $('accuracy').textContent = 'STALE FIX';
            $('session-detail').textContent = 'Waiting for a fresh GPS fix';
            toast('GPS update unavailable. Keeping the last position until GPS recovers.');
            return;
        }
        stopLive();
        $('demo').textContent = '▶ Auto tour';
        $('mode').textContent = '● DEMO · SOPHIA';
        position = { ...origin }; makeTargets();
        map?.setView([position.lat, position.lon], 15);
        $('session-title').textContent = 'Explore without limits';
        $('session-detail').textContent = 'Demo location · no permissions needed';
        toast('GPS unavailable: ' + error.message + '. Demo mode restored.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 1000 });
};
$('camera-toggle').onclick = async () => {
    if (stream) {
        stream.getTracks().forEach(track => track.stop()); stream = null;
        $('camera').srcObject = null; $('camera').style.display = 'none';
        document.body.classList.remove('camera-on'); $('camera-toggle').textContent = 'Camera on';
        return;
    }
    try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Use HTTPS or localhost for camera access');
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        $('camera').srcObject = stream; await $('camera').play();
        $('camera').style.display = 'block'; document.body.classList.add('camera-on');
        $('camera-toggle').textContent = 'Camera off';
        toast('Camera overlay enabled. This is a compass overlay, not surface-tracked AR.');
    } catch (error) {
        stream?.getTracks().forEach(track => track.stop()); stream = null;
        toast('Camera unavailable: ' + error.message);
    }
};
window.addEventListener('pagehide', () => {
    if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    stream?.getTracks().forEach(track => track.stop());
});
window.addEventListener('resize', () => {
    if (renderer) {
        renderer.setSize($('scene').clientWidth, $('scene').clientHeight);
        camera.aspect = $('scene').clientWidth / $('scene').clientHeight; camera.updateProjectionMatrix();
    }
    map?.invalidateSize();
});

// this draws a heading-up radar with the same gps targets
const radar = $('radar').getContext('2d');
function drawRadar(time) {
    const c = radar, size = 360, mid = 180, radius = 145;
    c.clearRect(0, 0, size, size);
    c.strokeStyle = '#6f9c7740'; c.lineWidth = 1;
    [radius / 3, radius * 2 / 3, radius].forEach(r => { c.beginPath(); c.arc(mid, mid, r, 0, Math.PI * 2); c.stroke(); });
    c.beginPath(); c.moveTo(mid, 20); c.lineTo(mid, 340); c.moveTo(20, mid); c.lineTo(340, mid); c.stroke();
    c.fillStyle = '#83a394'; c.font = '14px sans-serif'; c.textAlign = 'center';
    const northAngle = -shownHeading * rad;
    c.fillText('N', mid + Math.sin(northAngle) * 166, mid - Math.cos(northAngle) * 163 + 5);
    if (!reducedMotion) {
        c.save(); c.translate(mid, mid); c.rotate(time * .35);
        const gradient = c.createConicGradient(0, 0, 0); gradient.addColorStop(0, '#c6ff6b00'); gradient.addColorStop(.85, '#c6ff6b00'); gradient.addColorStop(1, '#c6ff6b25');
        c.fillStyle = gradient; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, radius, 0, Math.PI * 2); c.fill(); c.restore();
    }
    const distances = targets.map(target => measure(position, target));
    const range = Math.max(300, Math.ceil(Math.max(...distances.map(d => d.distance)) / 100) * 100);
    $('range').textContent = range >= 1000 ? (range / 1000).toFixed(1) + ' KM' : range + ' M';
    distances.forEach((value, i) => {
        const angle = (value.bearing - shownHeading) * rad, r = Math.min(value.distance / range, 1) * radius;
        const x = mid + Math.sin(angle) * r, y = mid - Math.cos(angle) * r;
        c.fillStyle = '#' + colors[i].toString(16); c.beginPath(); c.arc(x, y, i === selected ? 7 : 4, 0, Math.PI * 2); c.fill();
        if (i === selected) { c.strokeStyle = '#c6ff6b55'; c.beginPath(); c.arc(x, y, 13, 0, Math.PI * 2); c.stroke(); }
    });
    c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(mid, mid - 9); c.lineTo(mid - 6, mid + 6); c.lineTo(mid + 6, mid + 6); c.closePath(); c.fill();
}
let lastUI = -1;
function animate(time) {
    const seconds = time / 1000, dt = Math.min((time - lastTime) / 1000 || 0, .05); lastTime = time;
    if (!document.hidden) elapsed += dt;
    if (touring && !live) {
        const target = targets[selected], value = measure(position, target);
        heading = value.bearing;
        if (value.distance > 10) {
            const step = Math.min(1, dt * 12 / value.distance);
            position.lat += (target.lat - position.lat) * step;
            position.lon += (target.lon - position.lon) * step;
        } else {
            checked.add(selected); selected = (selected + 1) % targets.length; refreshMarkers();
        }
    }
    const delta = ((heading - shownHeading + 540) % 360) - 180;
    shownHeading = (shownHeading + delta * Math.min(1, dt * 6) + 360) % 360;
    const value = measure(position, targets[selected]);
    if (renderer) {
        compass.rotation.y = shownHeading * rad;
        compass.position.y = -.5 + (reducedMotion ? 0 : Math.sin(elapsed * .7) * .08);
        stars.visible = !stream;
        stars.rotation.y = reducedMotion ? 0 : elapsed * .008;
        beacons.forEach((beacon, i) => {
            const d = measure(position, targets[i]);
            // distance is compressed so faraway targets remain visible
            const radius = Math.min(4, Math.max(1.4, 1.6 + Math.log1p(d.distance / 50)));
            beacon.position.set(Math.sin(d.bearing * rad) * radius, 0, -Math.cos(d.bearing * rad) * radius);
            beacon.children[0].rotation.y = reducedMotion ? 0 : elapsed * .5;
            beacon.children[0].position.y = 1.4 + (reducedMotion ? 0 : Math.sin(elapsed * 1.5 + i) * .12);
            beacon.scale.setScalar(i === selected ? 1.2 : .65);
        });
        sweep.rotation.z = reducedMotion ? 0 : elapsed * .35;
        camera.position.set(0, innerWidth < 900 ? 5 : 8, innerWidth < 900 ? 9 : 15);
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
    }
    if (seconds - lastUI > .1) {
        lastUI = seconds;
        const h = Math.round(shownHeading) % 360;
        $('heading').textContent = String(h).padStart(3, '0');
        $('cardinal').textContent = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(h / 45) % 8];
        $('compass-track').style.transform = `translateX(${-1080 - shownHeading * 2 - 15}px)`;
        $('lat').textContent = Math.abs(position.lat).toFixed(5) + '° ' + (position.lat >= 0 ? 'N' : 'S');
        $('lon').textContent = Math.abs(position.lon).toFixed(5) + '° ' + (position.lon >= 0 ? 'E' : 'W');
        $('target-number').textContent = '0' + (selected + 1);
        $('target-name').textContent = targets[selected].name;
        const distance = value.distance >= 1000 ? (value.distance / 1000).toFixed(1) : Math.round(value.distance);
        $('distance').textContent = distance;
        $('distance-unit').textContent = value.distance >= 1000 ? 'KM AWAY' : 'METRES AWAY';
        $('floating-name').textContent = targets[selected].name.toUpperCase();
        $('floating-distance').textContent = distance + (value.distance >= 1000 ? ' km' : ' m') + ' / ' + (live ? 'LIVE GPS' : 'SIMULATED');
        const difference = ((value.bearing - shownHeading + 540) % 360) - 180;
        $('direction-arrow').style.transform = `rotate(${difference}deg)`;
        $('guidance').textContent = value.distance <= 25 ? 'You are in the arrival zone' : Math.abs(difference) < 15 ? 'Straight ahead' : difference < 0 ? 'Turn left toward the signal' : 'Turn right toward the signal';
        $('bearing').textContent = 'BEARING ' + String(Math.round(value.bearing) % 360).padStart(3, '0') + '°';
        $('arrive').disabled = value.distance > 25 || checked.has(selected);
        $('arrive').textContent = checked.has(selected) ? '✓ Signal explored' : value.distance <= 25 ? (live ? 'Check in here' : 'Demo check-in') : 'Move closer to check in';
        userMarker?.setLatLng([position.lat, position.lon]);
        route?.setLatLngs([[position.lat, position.lon], [targets[selected].lat, targets[selected].lon]]);
        drawRadar(elapsed);
    }
    requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
