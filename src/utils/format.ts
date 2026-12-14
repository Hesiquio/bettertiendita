import { WHATSAPP_PHONE } from '../lib/supabase';

const currencyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatCurrency(value: number): string {
  return currencyFormatter.format(Number.isFinite(value) ? value : 0);
}

export function formatPriceNumber(value: number): string {
  const num = Number.isFinite(value) ? value : 0;
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-MX', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeDay(iso: string): string {
  const date = new Date(iso);
  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return `Hoy, ${new Intl.DateTimeFormat('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date)}`;
  }

  return formatDateTime(iso);
}

export function buildWhatsappProductUrl(
  nombre: string,
  precio: number,
  phoneOverride?: string | null
): string {
  const mensaje = `Hola, me interesa el producto: ${nombre} ($${formatPriceNumber(precio)}) que vi en tu catálogo disponible.`;
  const cleanPhone = (phoneOverride ?? WHATSAPP_PHONE).replace(/\D/g, '');
  const base = cleanPhone ? `https://wa.me/${cleanPhone}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(mensaje)}`;
}
