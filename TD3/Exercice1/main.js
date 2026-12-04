// Base: https://threejs.org/manual/pages/creating-a-scene.html
// Adaptation pour le TD3 : sphère terrestre

import * as THREE from 'three';

// Source: https://threejs.org/manual/pages/creating-a-scene.html

// to create the 3D scene
const scene = new THREE.Scene();

// create the camera (what we see)
const camera = new THREE.PerspectiveCamera(
    75, window.innerWidth / window.innerHeight, 0.1, 1000
);

// the renderer camera to display everything
const renderer = new THREE.WebGLRenderer(); // creates the render
renderer.setSize(window.innerWidth, window.innerHeight); // sets size to browser window
document.body.appendChild(renderer.domElement); 

// Create a sphere with radius 1
const geometry = new THREE.SphereGeometry(1, 32, 32);

// Give the sphere a blue color
// Load Earth texture
const texture = new THREE.TextureLoader().load('earth.jpg');
texture.colorSpace = THREE.SRGBColorSpace;
const material = new THREE.MeshStandardMaterial({ map: texture });
const earth = new THREE.Mesh(geometry, material);
scene.add(earth);

// Add light to see the sphere
const light = new THREE.AmbientLight(0xffffff, 2);
scene.add(light);

// Move the camera back
camera.position.z = 3;

// Rotate and display the sphere
function animate() {
    earth.rotation.y += 0.005;
    renderer.render(scene, camera);
}

renderer.setAnimationLoop(animate);


// Convert GPS coordinates to 3D coordinates
function latLonToXYZ(lat, lon, r = 1) {
    const phi = lat * Math.PI / 180;
    const theta = lon * Math.PI / 180;

    const x = r * Math.cos(phi) * Math.sin(theta);
    const y = r * Math.sin(phi);
    const z = -r * Math.cos(phi) * Math.cos(theta);

    return { x, y, z };
}

console.log(latLonToXYZ(0, 0));



//red mark on Earth
const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.03, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xff0000 })
);
earth.add(marker);


// Get GPS position and move the marker
navigator.geolocation.getCurrentPosition(function(p) {
    const pos = latLonToXYZ(
        p.coords.latitude,
        p.coords.longitude,
        1.03
    );
    marker.position.set(pos.x, pos.y, pos.z);
});




// Add a country flag on Earth
function addFlag(lat, lon, image) {
    const pos = latLonToXYZ(lat, lon, 1.05);
    const texture = new THREE.TextureLoader().load(image);

    const flag = new THREE.Mesh(
        new THREE.PlaneGeometry(0.25, 0.15),
        new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
    );

    flag.position.set(pos.x, pos.y, pos.z);
    flag.lookAt(pos.x * 2, pos.y * 2, pos.z * 2);
    earth.add(flag);
}

// Coordinates from REST Countries
addFlag(60, -95, 'canada.png');
addFlag(46, 2, 'france.png');
addFlag(21, 57, 'oman.png');

// Load the flag image
const flag = new THREE.TextureLoader().load('canada.png');
const flagMarker = new THREE.Mesh(
    new THREE.PlaneGeometry(0.25, 0.15),
    new THREE.MeshBasicMaterial({ map: flag, side: THREE.DoubleSide })
);

flagMarker.position.set(canada.x, canada.y, canada.z);
flagMarker.lookAt(canada.x * 2, canada.y * 2, canada.z * 2);
earth.add(flagMarker);


