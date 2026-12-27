'use client';

import { Canvas } from '@react-three/fiber';
import { Text, Float, ContactShadows } from '@react-three/drei';
import { Suspense, useRef, useEffect, useState } from 'react';
import type { MeshPhysicalMaterial, Object3D } from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

function AnimatedText() {
  const textRef = useRef<Object3D | null>(null);
  const materialRef = useRef<MeshPhysicalMaterial | null>(null);
  const [content, setContent] = useState('4,281,902');

  useEffect(() => {
    const mat = materialRef.current;
    const mesh = textRef.current;
    if (!mat || !mesh) return;
    if (typeof document !== 'undefined' && !document.querySelector('.hero-container')) return;

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: '.hero-container',
        start: 'top top',
        end: 'bottom center',
        scrub: 1,
      },
    });

    tl.to(
      mat,
      {
        transmission: 0.9,
        roughness: 0.1,
        thickness: 2,
        ior: 1.5,
        color: '#17A6C8',
        duration: 1,
      },
      0,
    );

    tl.to(
      mesh.position,
      {
        z: 2,
        duration: 1,
      },
      0,
    );

    tl.call(
      () => {
        setContent('VOICE OF THE PEOPLE');
      },
      [],
      0.5,
    );

    tl.call(
      () => {
        setContent('4,281,902');
      },
      [],
      0.49,
    );

    return () => {
      tl.kill();
    };
  }, []);

  return (
    <Float speed={2} rotationIntensity={0.2} floatIntensity={0.5}>
      <Text
        ref={textRef}
        fontSize={1.5}
        maxWidth={200}
        lineHeight={1}
        letterSpacing={0.02}
        textAlign="center"
        position={[0, 0, 0]}
      >
        {content}
        <meshPhysicalMaterial
          ref={materialRef}
          color="#0E7C96"
          transmission={0.5}
          opacity={1}
          metalness={0.1}
          roughness={0.4}
          ior={1.2}
          thickness={0.5}
          transparent
        />
      </Text>
    </Float>
  );
}

export function HeroCanvas() {
  return (
    <div className="absolute inset-0 z-0 pointer-events-none">
      <Canvas camera={{ position: [0, 0, 8], fov: 45 }}>
        <Suspense fallback={null}>
          <ambientLight intensity={0.65} />
          <hemisphereLight args={['#E2F3F7', '#082A33', 1.1]} />
          <directionalLight position={[10, 10, 10]} intensity={1.15} />
          <pointLight position={[-8, 6, 6]} intensity={1.1} color="#17A6C8" />
          <AnimatedText />
          <ContactShadows position={[0, -2, 0]} opacity={0.4} scale={20} blur={2} far={4} frames={1} />
        </Suspense>
      </Canvas>
    </div>
  );
}
