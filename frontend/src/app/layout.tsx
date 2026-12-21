import type { Metadata } from 'next';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import './globals.css';
import './enhancements.css';
export const metadata: Metadata = { title: 'SPBN · Sistema de Planificación de Bienes Nacionales', description: 'De la visión a la ejecución. Tu portafolio estratégico conectado.' };
export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="es"><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" /></head><body>{children}</body></html>; }
