# BetterTiendita — PWA de Inventario y Estados WhatsApp

Aplicación Web Progresiva (PWA) móvil-primero diseñada para distribuidoras de productos con entrega inmediata (estilo Betterware).

## Stack Tecnológico
- **React 19 + Vite + TypeScript**
- **Tailwind CSS v4 + Lucide React**
- **PWA (`vite-plugin-pwa`)** instalable en Android / iOS (`display: "standalone"`)
- **Supabase** (PostgreSQL + Storage bucket público `productos`)
- **Escáner de códigos de barras** (`@zxing/browser` + `@zxing/library`, cámara trasera, linterna y cooldown de 2s)
- **Generador de Estados WhatsApp** (`html-to-image` a 1080 × 1920 px + Web Share API)

## Configuración rápida

### 1. Crear tablas y políticas en Supabase
Abre el **SQL Editor** de tu proyecto en Supabase:
`https://supabase.com/dashboard/project/geylitdjyqjfoobyembd/sql/new`

Pega y ejecuta el contenido completo de [`supabase/schema.sql`](supabase/schema.sql).

*(Opcional con Supabase CLI si ya iniciaste sesión con `npx supabase login`:)*
```bash
npx supabase link --project-ref geylitdjyqjfoobyembd
npx supabase db push
```

### 2. Variables de entorno
El archivo `.env` ya está preconfigurado con tu URL y clave pública (`publishable key`). Revisa `.env.example` para opciones adicionales como `VITE_WHATSAPP_PHONE`, `VITE_ADMIN_PIN` o `VITE_STORE_NAME`.

> **Seguridad:** Nunca coloques la clave `sb_secret_...` en el frontend (`.env` con prefijo `VITE_`). Usa únicamente la clave pública `sb_publishable_...`.

### 3. Ejecutar en desarrollo o producción
```bash
npm install
npm run dev
```

Para compilar la PWA de producción:
```bash
npm run build
npm run preview
```

## Rutas principales
- `/escaner` — Escáner rápido (Modo Entrada `+1`, Modo Venta `-1`, registro rápido con cámara y compresión automática a 800px).
- `/inventario` — Buscador instantáneo, filtros por categoría, stock rápido `[-]` / `[+]`, edición y enlace al catálogo público.
- `/estados` — Creador de Estados WhatsApp (`1080 × 1920 px`) con 1 a 4 productos, 3 plantillas y compartir nativo.
- `/ventas` — Resumen diario, semanal y mensual con opción de deshacer ventas por error.
- `/catalogo` — Catálogo público limpio para clientas (solo productos activos con stock > 0 y botón directo a WhatsApp).
