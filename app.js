// Register GSAP ScrollTrigger plugin
gsap.registerPlugin(ScrollTrigger);

// Wait for DOM content to load
document.addEventListener('DOMContentLoaded', () => {
  initLenis();
  initThreeJS();
  initGSAPAnimations();
});

// Refresh ScrollTrigger calculations after everything is fully loaded
window.addEventListener('load', () => {
  ScrollTrigger.refresh();
});

let lenis;
let scene, camera, renderer, neuralNetwork, particles, lineSegments;
let nodePositions, linePositions, lineColors;
let nodeData = [];
let maxNodes = 100;
let connectionDist = 1.9;
let mouse = { x: 0, y: 0 };
let targetMouse = { x: 0, y: 0 };
let globalColor = new THREE.Color(0x6366f1); // initial indigo color
let networkColor = { r: 99 / 255, g: 102 / 255, b: 241 / 255 }; // proxy object for GSAP to animate safely

// 1. Initialize Lenis Smooth Scroll
function initLenis() {
  lenis = new Lenis({
    duration: 1.2,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    touchMultiplier: 2,
    infinite: false,
  });

  // Sync scroll position with GSAP ScrollTrigger
  lenis.on('scroll', ScrollTrigger.update);

  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });

  gsap.ticker.lagSmoothing(0);
}

// 2. Initialize Three.js Scene
function initThreeJS() {
  const canvas = document.querySelector('#webgl-canvas');
  if (!canvas) return;

  // Scene
  scene = new THREE.Scene();

  // Camera
  camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.z = 5;

  // Renderer
  renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    alpha: true
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  // Lights
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.3);
  scene.add(ambientLight);

  const pointLight1 = new THREE.PointLight(0x6366f1, 2.5, 30);
  pointLight1.position.set(5, 5, 4);
  scene.add(pointLight1);

  const pointLight2 = new THREE.PointLight(0x06b6d4, 2, 30);
  pointLight2.position.set(-5, -5, 4);
  scene.add(pointLight2);

  // --- CSE Neural Network Graph Setup ---
  neuralNetwork = new THREE.Group();
  scene.add(neuralNetwork);

  // Nodes (Vertices)
  const nodeGeometry = new THREE.BufferGeometry();
  nodePositions = new Float32Array(maxNodes * 3);

  const r = 2.2; // radius of neural sphere

  for (let i = 0; i < maxNodes; i++) {
    // Distribute nodes randomly inside a sphere shape (Neural brain structure)
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos((Math.random() * 2) - 1);

    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.sin(phi) * Math.sin(theta);
    const z = r * Math.cos(phi);

    nodePositions[i * 3] = x;
    nodePositions[i * 3 + 1] = y;
    nodePositions[i * 3 + 2] = z;

    nodeData.push({
      originalX: x,
      originalY: y,
      originalZ: z,
      speed: 0.4 + Math.random() * 0.8,
      angle: Math.random() * Math.PI * 2,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 0.01,
        (Math.random() - 0.5) * 0.01,
        (Math.random() - 0.5) * 0.01
      )
    });
  }

  nodeGeometry.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));

  // Glowing Points Material for Nodes
  const nodeMaterial = new THREE.PointsMaterial({
    size: 0.12,
    color: globalColor,
    transparent: true,
    opacity: 0.9,
    sizeAttenuation: true
  });

  const nodesMesh = new THREE.Points(nodeGeometry, nodeMaterial);
  neuralNetwork.add(nodesMesh);

  // Links (Edges) between Nodes
  const maxConnections = maxNodes * maxNodes;
  const lineGeometry = new THREE.BufferGeometry();
  linePositions = new Float32Array(maxConnections * 3 * 2);
  lineColors = new Float32Array(maxConnections * 3 * 2);

  lineGeometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  lineGeometry.setAttribute('color', new THREE.BufferAttribute(lineColors, 3));

  const lineMaterial = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.4,
    linewidth: 1, // Note: line thickness usually restricted to 1px by WebGL implementations
    blending: THREE.AdditiveBlending
  });

  lineSegments = new THREE.LineSegments(lineGeometry, lineMaterial);
  neuralNetwork.add(lineSegments);

  // --- Background ambient particles ---
  const particlesCount = window.innerWidth < 768 ? 400 : 1000;
  const particlesGeometry = new THREE.BufferGeometry();
  const bgPositions = new Float32Array(particlesCount * 3);

  for (let i = 0; i < particlesCount * 3; i += 3) {
    bgPositions[i] = (Math.random() - 0.5) * 25;
    bgPositions[i + 1] = (Math.random() - 0.5) * 25;
    bgPositions[i + 2] = (Math.random() - 0.5) * 20;
  }

  particlesGeometry.setAttribute('position', new THREE.BufferAttribute(bgPositions, 3));

  const particlesMaterial = new THREE.PointsMaterial({
    size: 0.03,
    color: 0x64748b,
    transparent: true,
    opacity: 0.4,
    sizeAttenuation: true
  });

  particles = new THREE.Points(particlesGeometry, particlesMaterial);
  scene.add(particles);

  // Initial Layout Alignment
  alignThreeJSObject();

  // Mouse Move Listener
  window.addEventListener('mousemove', (e) => {
    targetMouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
    targetMouse.y = -(e.clientY / window.innerHeight - 0.5) * 2;
  });

  // Resize Listener
  window.addEventListener('resize', onWindowResize);

  // Animation Loop
  const clock = new THREE.Clock();

  const animate = () => {
    const elapsedTime = clock.getElapsedTime();

    // Lerp Mouse interaction
    mouse.x += (targetMouse.x - mouse.x) * 0.08;
    mouse.y += (targetMouse.y - mouse.y) * 0.08;

    // 1. Move and animate individual Neural Nodes
    const posAttr = nodesMesh.geometry.attributes.position;
    for (let i = 0; i < maxNodes; i++) {
      const node = nodeData[i];
      node.angle += 0.005 * node.speed;

      // Update nodes positions by gently orbiting their origin coordinates
      posAttr.setX(i, node.originalX + Math.sin(node.angle) * 0.35);
      posAttr.setY(i, node.originalY + Math.cos(node.angle * 0.8) * 0.35);
      posAttr.setZ(i, node.originalZ + Math.sin(node.angle * 1.2) * 0.25);
    }
    posAttr.needsUpdate = true;

    // Update nodes active color dynamically based on GSAP transitions
    globalColor.setRGB(networkColor.r, networkColor.g, networkColor.b);
    nodeMaterial.color.copy(globalColor);

    // 2. Compute connections (edges) dynamically based on distance threshold
    let vertexpos = 0;
    let colorpos = 0;
    let numConnected = 0;

    for (let i = 0; i < maxNodes; i++) {
      const x1 = posAttr.getX(i);
      const y1 = posAttr.getY(i);
      const z1 = posAttr.getZ(i);

      for (let j = i + 1; j < maxNodes; j++) {
        const x2 = posAttr.getX(j);
        const y2 = posAttr.getY(j);
        const z2 = posAttr.getZ(j);

        const dx = x1 - x2;
        const dy = y1 - y2;
        const dz = z1 - z2;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

        // If nodes are close enough, connect them
        if (dist < connectionDist) {
          linePositions[vertexpos++] = x1;
          linePositions[vertexpos++] = y1;
          linePositions[vertexpos++] = z1;

          linePositions[vertexpos++] = x2;
          linePositions[vertexpos++] = y2;
          linePositions[vertexpos++] = z2;

          // Compute opacity/color based on distance
          const alpha = 1.0 - (dist / connectionDist);

          // Blend line colors using the current active GSAP color
          lineColors[colorpos++] = globalColor.r * alpha;
          lineColors[colorpos++] = globalColor.g * alpha;
          lineColors[colorpos++] = globalColor.b * alpha;

          lineColors[colorpos++] = globalColor.r * alpha;
          lineColors[colorpos++] = globalColor.g * alpha;
          lineColors[colorpos++] = globalColor.b * alpha;

          numConnected++;
        }
      }
    }

    lineSegments.geometry.setDrawRange(0, numConnected * 2);
    lineSegments.geometry.attributes.position.needsUpdate = true;
    lineSegments.geometry.attributes.color.needsUpdate = true;

    // Rotate Neural Network group
    if (neuralNetwork) {
      neuralNetwork.rotation.y = elapsedTime * 0.08 + mouse.x * 0.35;
      neuralNetwork.rotation.x = elapsedTime * 0.05 + mouse.y * 0.35;
    }

    // Drift background particles
    if (particles) {
      particles.rotation.y = elapsedTime * 0.015 + mouse.x * 0.05;
      particles.rotation.x = elapsedTime * 0.008 + mouse.y * 0.05;
    }

    renderer.render(scene, camera);
    requestAnimationFrame(animate);
  };

  animate();
}

// Adjust neural network size and alignment based on screen layout
function alignThreeJSObject() {
  if (!neuralNetwork) return;
  const width = window.innerWidth;

  if (width < 992) {
    // Tablet/Mobile layouts
    neuralNetwork.position.set(0, -1.3, -1);
    neuralNetwork.scale.setScalar(0.7);
  } else {
    // Desktop layout
    neuralNetwork.position.set(2, 0, 0);
    neuralNetwork.scale.setScalar(1.0);
  }
}

// Handle window resize event
function onWindowResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  alignThreeJSObject();
}

// 3. GSAP animations tied to ScrollTrigger
function initGSAPAnimations() {
  const isMobile = window.innerWidth < 992;

  // Make sure ScrollTrigger works seamlessly with Lenis smooth scroll
  ScrollTrigger.defaults({
    markers: false
  });

  // GSAP animations for Hero text on load
  gsap.from('.reveal-text', {
    y: 50,
    opacity: 0,
    duration: 1.2,
    ease: 'power4.out',
    stagger: 0.15
  });

  gsap.from('.reveal-text-slow', {
    y: 30,
    opacity: 0,
    duration: 1.4,
    ease: 'power3.out',
    delay: 0.4
  });

  gsap.from('.reveal-btn', {
    y: 20,
    opacity: 0,
    duration: 1,
    ease: 'power3.out',
    delay: 0.7
  });

  gsap.from('.hero-img-wrapper', {
    scale: 0.4,
    opacity: 0,
    duration: 1.6,
    ease: 'elastic.out(1, 0.6)',
    delay: 0.5
  });

  // --- ScrollTrigger sync with Neural Network position and colors ---

  // Phase 1: Scroll from Home to About
  // Move neural network behind the about card and scale it up to act as a glowing digital web background
  const tlAbout = gsap.timeline({
    scrollTrigger: {
      trigger: '#about',
      start: 'top bottom',
      end: 'top 30%',
      scrub: 1.2,
    }
  });

  tlAbout.to(neuralNetwork.position, {
    x: 0,
    y: isMobile ? 0 : 0.2,
    z: isMobile ? -3.5 : -2.8,
  })
    .to(neuralNetwork.scale, {
      x: isMobile ? 1.0 : 1.8,
      y: isMobile ? 1.0 : 1.8,
      z: isMobile ? 1.0 : 1.8,
    }, 0)
    .to(networkColor, {
      r: 168 / 255, // a8
      g: 85 / 255,  // 55
      b: 247 / 255, // f7 (Purple Accent)
    }, 0);

  // Phase 2: Scroll from About to Skills
  // Move neural network to the left side and change color to cyan
  const tlSkills = gsap.timeline({
    scrollTrigger: {
      trigger: '#skills',
      start: 'top bottom',
      end: 'top 30%',
      scrub: 1.2,
    }
  });

  tlSkills.to(neuralNetwork.position, {
    x: isMobile ? 0 : -2.3,
    y: isMobile ? -1.2 : -0.2,
    z: isMobile ? -1.5 : -0.5,
  })
    .to(neuralNetwork.scale, {
      x: isMobile ? 0.75 : 1.15,
      y: isMobile ? 0.75 : 1.15,
      z: isMobile ? 0.75 : 1.15,
    }, 0)
    .to(networkColor, {
      r: 6 / 255,   // 06
      g: 182 / 255, // b6
      b: 212 / 255, // d4 (Cyan Accent)
    }, 0);

  // Phase 3: Scroll from Skills to Contact
  // Move neural network back to the background center and reset color to Indigo
  const tlContact = gsap.timeline({
    scrollTrigger: {
      trigger: '#contact',
      start: 'top bottom',
      end: 'top 30%',
      scrub: 1.2,
    }
  });

  tlContact.to(neuralNetwork.position, {
    x: 0,
    y: isMobile ? 0 : 0,
    z: -3,
  })
    .to(neuralNetwork.scale, {
      x: isMobile ? 1.0 : 1.5,
      y: isMobile ? 1.0 : 1.5,
      z: isMobile ? 1.0 : 1.5,
    }, 0)
    .to(networkColor, {
      r: 99 / 255,  // 63
      g: 102 / 255, // 66
      b: 241 / 255, // f1 (Indigo Accent)
    }, 0);

  // --- ScrollTrigger HTML Content Animations ---

  // About Section card fade & rise
  gsap.from('.about-card', {
    scrollTrigger: {
      trigger: '#about',
      start: 'top 85%',
      toggleActions: 'play none none reverse',
    },
    y: 70,
    opacity: 0,
    duration: 1.2,
    ease: 'power3.out'
  });

  // Skills Section cards cascade entry
  gsap.from('.skill-card', {
    scrollTrigger: {
      trigger: '#skills',
      start: 'top 85%',
      toggleActions: 'play none none reverse',
    },
    y: 50,
    opacity: 0,
    stagger: 0.08,
    duration: 0.85,
    ease: 'power3.out'
  });

  // Contact Form and Map layout entry
  gsap.from('#contact .glass-card', {
    scrollTrigger: {
      trigger: '#contact',
      start: 'top 85%',
      toggleActions: 'play none none reverse',
    },
    y: 60,
    opacity: 0,
    duration: 1.2,
    ease: 'power3.out'
  });
}
