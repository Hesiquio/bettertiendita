import { forwardRef } from 'react';
import { Package, Sparkles, Tag, Zap } from 'lucide-react';
import { getPrecioEfectivo, tieneOferta, type Producto } from '../types/database';
import { formatPriceNumber } from '../utils/format';

export type StatusThemeId = 'turquesa' | 'coral' | 'crema';

export interface StatusThemeConfig {
  id: StatusThemeId;
  name: string;
  swatch: string;
  bgStyle: React.CSSProperties;
  orbTop: string;
  orbBottom: string;
  headerText: string;
  badgeBg: string;
  badgeText: string;
  cardBg: string;
  cardBorder: string;
  titleColor: string;
  descColor: string;
  priceBg: string;
  priceText: string;
  offerPriceBg: string;
  footerBg: string;
  footerText: string;
  brandPillBg: string;
  brandPillText: string;
}

export const STATUS_THEMES: Record<StatusThemeId, StatusThemeConfig> = {
  turquesa: {
    id: 'turquesa',
    name: 'Turquesa Clásico',
    swatch: 'linear-gradient(135deg, #00C4B4, #00796B)',
    bgStyle: {
      background: 'linear-gradient(160deg, #00C4B4 0%, #00A093 48%, #006D68 100%)',
    },
    orbTop: 'rgba(255, 255, 255, 0.16)',
    orbBottom: 'rgba(13, 245, 224, 0.18)',
    headerText: '#FFFFFF',
    badgeBg: '#FFE66D',
    badgeText: '#0B3B38',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(255, 255, 255, 0.9)',
    titleColor: '#0F172A',
    descColor: '#475569',
    priceBg: '#00897B',
    priceText: '#FFFFFF',
    offerPriceBg: '#FF5A5F',
    footerBg: 'rgba(255, 255, 255, 0.18)',
    footerText: '#FFFFFF',
    brandPillBg: 'rgba(255, 255, 255, 0.2)',
    brandPillText: '#FFFFFF',
  },
  coral: {
    id: 'coral',
    name: 'Coral / Oferta',
    swatch: 'linear-gradient(135deg, #FF6B6B, #E11D48)',
    bgStyle: {
      background: 'linear-gradient(160deg, #FF7058 0%, #FF4D6D 52%, #C81E4A 100%)',
    },
    orbTop: 'rgba(255, 232, 133, 0.22)',
    orbBottom: 'rgba(255, 255, 255, 0.14)',
    headerText: '#FFFFFF',
    badgeBg: '#FEF08A',
    badgeText: '#7F1D1D',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(255, 255, 255, 0.92)',
    titleColor: '#1E293B',
    descColor: '#475569',
    priceBg: '#E11D48',
    priceText: '#FFFFFF',
    offerPriceBg: '#FF5A5F',
    footerBg: 'rgba(255, 255, 255, 0.2)',
    footerText: '#FFFFFF',
    brandPillBg: 'rgba(255, 255, 255, 0.22)',
    brandPillText: '#FFFFFF',
  },
  crema: {
    id: 'crema',
    name: 'Minimalista Crema',
    swatch: 'linear-gradient(135deg, #FAF6F0, #E7D7C1)',
    bgStyle: {
      background: 'linear-gradient(165deg, #FBF8F3 0%, #F4ECE1 55%, #EADBC8 100%)',
    },
    orbTop: 'rgba(0, 168, 150, 0.1)',
    orbBottom: 'rgba(180, 142, 99, 0.15)',
    headerText: '#0F4C45',
    badgeBg: '#00897B',
    badgeText: '#FFFFFF',
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(15, 76, 69, 0.12)',
    titleColor: '#0F2E2B',
    descColor: '#526563',
    priceBg: '#0F4C45',
    priceText: '#FFFFFF',
    offerPriceBg: '#E11D48',
    footerBg: '#0F4C45',
    footerText: '#FFFFFF',
    brandPillBg: 'rgba(15, 76, 69, 0.09)',
    brandPillText: '#0F4C45',
  },
};

interface WhatsappCanvasProps {
  products: Producto[];
  themeId: StatusThemeId;
  headerText: string;
  footerText: string;
  storeName: string;
}

function withCorsParam(url: string): string {
  if (!url.startsWith('http')) return url;
  return url.includes('?') ? `${url}&cors=1` : `${url}?cors=1`;
}

function ProductPhoto({ product, className }: { product: Producto; className?: string }) {
  if (!product.imagen_url) {
    return (
      <div
        className={`flex items-center justify-center bg-slate-100 text-slate-300 ${className ?? ''}`}
      >
        <Package className="h-24 w-24" />
      </div>
    );
  }

  return (
    <img
      src={withCorsParam(product.imagen_url)}
      alt={product.nombre}
      crossOrigin="anonymous"
      decoding="sync"
      loading="eager"
      className={`object-cover ${className ?? ''}`}
    />
  );
}

function PricePill({
  product,
  theme,
  size = 'md',
}: {
  product: Producto;
  theme: StatusThemeConfig;
  size?: 'lg' | 'md' | 'sm';
}) {
  const isOffer = tieneOferta(product);
  const price = getPrecioEfectivo(product);

  const sizeStyles =
    size === 'lg'
      ? { padding: '20px 38px', fontSize: '68px', oldFontSize: '34px', borderRadius: '32px' }
      : size === 'md'
        ? { padding: '14px 28px', fontSize: '48px', oldFontSize: '26px', borderRadius: '24px' }
        : { padding: '12px 22px', fontSize: '40px', oldFontSize: '22px', borderRadius: '22px' };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div
        style={{
          backgroundColor: isOffer ? theme.offerPriceBg : theme.priceBg,
          color: theme.priceText,
          padding: sizeStyles.padding,
          borderRadius: sizeStyles.borderRadius,
          boxShadow: '0 14px 30px rgba(15, 23, 42, 0.16)',
        }}
        className="inline-flex items-baseline gap-1 font-extrabold leading-none tracking-tight"
      >
        <span style={{ fontSize: `${Math.round(parseInt(sizeStyles.fontSize, 10) * 0.6)}px` }}>$</span>
        <span style={{ fontSize: sizeStyles.fontSize }}>{formatPriceNumber(price)}</span>
      </div>

      {isOffer && (
        <div className="flex flex-col">
          <span
            style={{
              fontSize: '20px',
              color: '#E11D48',
            }}
            className="font-extrabold uppercase tracking-wider"
          >
            ¡OFERTA!
          </span>
          <span
            style={{ fontSize: sizeStyles.oldFontSize }}
            className="font-bold text-slate-400 line-through"
          >
            ${formatPriceNumber(product.precio_catalogo)}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Lienzo exacto de 1080 x 1920 px (9:16) para exportar con html-to-image en alta resolución.
 * Todas las imágenes externas incluyen crossOrigin="anonymous".
 */
export const WhatsappCanvas = forwardRef<HTMLDivElement, WhatsappCanvasProps>(
  function WhatsappCanvas({ products, themeId, headerText, footerText, storeName }, ref) {
    const theme = STATUS_THEMES[themeId];
    const count = products.length;

    return (
      <div
        ref={ref}
        style={{
          width: '1080px',
          height: '1920px',
          ...theme.bgStyle,
          fontFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
        }}
        className="relative flex flex-col justify-between overflow-hidden p-[64px]"
      >
        {/* Decoración orgánica sutil */}
        <div
          style={{
            position: 'absolute',
            top: '-180px',
            right: '-140px',
            width: '620px',
            height: '620px',
            borderRadius: '9999px',
            backgroundColor: theme.orbTop,
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            bottom: '-200px',
            left: '-160px',
            width: '680px',
            height: '680px',
            borderRadius: '9999px',
            backgroundColor: theme.orbBottom,
            pointerEvents: 'none',
          }}
        />

        {/* Encabezado */}
        <header className="relative z-10 flex flex-col items-center text-center">
          <div className="mb-6 flex items-center gap-4">
            <span
              style={{
                backgroundColor: theme.brandPillBg,
                color: theme.brandPillText,
                fontSize: '26px',
              }}
              className="inline-flex items-center gap-2.5 rounded-full px-7 py-3 font-extrabold uppercase tracking-[0.14em]"
            >
              <Sparkles className="h-7 w-7" />
              {storeName}
            </span>
            <span
              style={{
                backgroundColor: theme.badgeBg,
                color: theme.badgeText,
                fontSize: '24px',
              }}
              className="inline-flex items-center gap-2 rounded-full px-6 py-3 font-extrabold uppercase tracking-wider shadow-lg"
            >
              <Zap className="h-6 w-6" />
              ENTREGA INMEDIATA
            </span>
          </div>

          <h1
            style={{
              color: theme.headerText,
              fontSize: headerText.length > 36 ? '58px' : '68px',
              lineHeight: 1.12,
            }}
            className="max-w-[920px] font-extrabold tracking-tight"
          >
            {headerText || '¡Disponible hoy para entrega inmediata!'}
          </h1>
        </header>

        {/* Cuerpo dinámico según 1, 2, 3 o 4 productos */}
        <main className="relative z-10 my-10 flex flex-1 flex-col justify-center">
          {count === 0 && (
            <div
              style={{
                backgroundColor: 'rgba(255,255,255,0.9)',
                borderRadius: '48px',
              }}
              className="flex h-[980px] flex-col items-center justify-center p-16 text-center shadow-2xl"
            >
              <Package className="mb-6 h-32 w-32 text-teal-600" />
              <p style={{ fontSize: '46px' }} className="font-extrabold text-slate-800">
                Selecciona de 1 a 4 productos
              </p>
              <p style={{ fontSize: '30px' }} className="mt-4 text-slate-500">
                Tu diseño de Estado de WhatsApp aparecerá aquí en vivo.
              </p>
            </div>
          )}

          {/* LAYOUT 1 PRODUCTO: Hero protagonista */}
          {count === 1 && (
            <div
              style={{
                backgroundColor: theme.cardBg,
                border: `4px solid ${theme.cardBorder}`,
                borderRadius: '54px',
                boxShadow: '0 32px 70px rgba(15, 23, 42, 0.22)',
              }}
              className="flex flex-1 flex-col overflow-hidden p-[42px]"
            >
              <div className="relative min-h-0 flex-1 overflow-hidden rounded-[38px] bg-slate-100">
                <ProductPhoto product={products[0]} className="h-full w-full" />
                <div
                  style={{
                    backgroundColor: theme.badgeBg,
                    color: theme.badgeText,
                    fontSize: '26px',
                  }}
                  className="absolute left-7 top-7 inline-flex items-center gap-2 rounded-full px-7 py-3 font-extrabold uppercase tracking-wider shadow-xl"
                >
                  <Tag className="h-6 w-6" />
                  {products[0].categoria}
                </div>
              </div>

              <div className="flex flex-col items-center pt-10 text-center">
                <h2
                  style={{ color: theme.titleColor, fontSize: '54px', lineHeight: 1.15 }}
                  className="line-clamp-2 font-extrabold"
                >
                  {products[0].nombre}
                </h2>
                {products[0].descripcion && (
                  <p
                    style={{ color: theme.descColor, fontSize: '30px', lineHeight: 1.35 }}
                    className="mt-4 line-clamp-2 max-w-[820px] font-medium"
                  >
                    {products[0].descripcion}
                  </p>
                )}
                <div className="mt-8">
                  <PricePill product={products[0]} theme={theme} size="lg" />
                </div>
              </div>
            </div>
          )}

          {/* LAYOUT 2 PRODUCTOS: División superior / inferior limpia */}
          {count === 2 && (
            <div className="flex flex-1 flex-col gap-[36px]">
              {products.map((product, index) => (
                <div
                  key={product.id}
                  style={{
                    backgroundColor: theme.cardBg,
                    border: `4px solid ${theme.cardBorder}`,
                    borderRadius: '46px',
                    boxShadow: '0 24px 54px rgba(15, 23, 42, 0.2)',
                  }}
                  className={`flex flex-1 items-center gap-[36px] overflow-hidden p-[32px] ${
                    index === 1 ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  <div className="h-full w-[440px] shrink-0 overflow-hidden rounded-[34px] bg-slate-100">
                    <ProductPhoto product={product} className="h-full w-full" />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col justify-center gap-5 px-2">
                    <span
                      style={{ fontSize: '22px' }}
                      className="inline-block w-fit rounded-full bg-slate-100 px-5 py-1.5 font-extrabold uppercase tracking-wider text-slate-600"
                    >
                      {product.categoria}
                    </span>
                    <h2
                      style={{ color: theme.titleColor, fontSize: '42px', lineHeight: 1.18 }}
                      className="line-clamp-3 font-extrabold"
                    >
                      {product.nombre}
                    </h2>
                    {product.descripcion && (
                      <p
                        style={{ color: theme.descColor, fontSize: '25px', lineHeight: 1.35 }}
                        className="line-clamp-2 font-medium"
                      >
                        {product.descripcion}
                      </p>
                    )}
                    <div className="pt-2">
                      <PricePill product={product} theme={theme} size="md" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* LAYOUT 3 PRODUCTOS: 1 grande arriba + 2 abajo */}
          {count === 3 && (
            <div className="flex flex-1 flex-col gap-[32px]">
              {/* Producto destacado superior */}
              <div
                style={{
                  backgroundColor: theme.cardBg,
                  border: `4px solid ${theme.cardBorder}`,
                  borderRadius: '44px',
                  boxShadow: '0 24px 54px rgba(15, 23, 42, 0.2)',
                }}
                className="flex h-[540px] items-center gap-[34px] overflow-hidden p-[28px]"
              >
                <div className="h-full w-[460px] shrink-0 overflow-hidden rounded-[30px] bg-slate-100">
                  <ProductPhoto product={products[0]} className="h-full w-full" />
                </div>
                <div className="flex min-w-0 flex-1 flex-col justify-center gap-4">
                  <span
                    style={{ fontSize: '20px' }}
                    className="w-fit rounded-full bg-slate-100 px-4 py-1.5 font-extrabold uppercase tracking-wider text-slate-600"
                  >
                    {products[0].categoria}
                  </span>
                  <h2
                    style={{ color: theme.titleColor, fontSize: '40px', lineHeight: 1.16 }}
                    className="line-clamp-3 font-extrabold"
                  >
                    {products[0].nombre}
                  </h2>
                  {products[0].descripcion && (
                    <p
                      style={{ color: theme.descColor, fontSize: '24px', lineHeight: 1.3 }}
                      className="line-clamp-2 font-medium"
                    >
                      {products[0].descripcion}
                    </p>
                  )}
                  <div className="pt-2">
                    <PricePill product={products[0]} theme={theme} size="md" />
                  </div>
                </div>
              </div>

              {/* 2 productos inferiores */}
              <div className="grid flex-1 grid-cols-2 gap-[32px]">
                {products.slice(1).map((product) => (
                  <div
                    key={product.id}
                    style={{
                      backgroundColor: theme.cardBg,
                      border: `4px solid ${theme.cardBorder}`,
                      borderRadius: '42px',
                      boxShadow: '0 22px 48px rgba(15, 23, 42, 0.18)',
                    }}
                    className="flex flex-col overflow-hidden p-[24px]"
                  >
                    <div className="h-[370px] w-full overflow-hidden rounded-[28px] bg-slate-100">
                      <ProductPhoto product={product} className="h-full w-full" />
                    </div>
                    <div className="flex flex-1 flex-col justify-between pt-5">
                      <h2
                        style={{ color: theme.titleColor, fontSize: '33px', lineHeight: 1.2 }}
                        className="line-clamp-2 font-extrabold"
                      >
                        {product.nombre}
                      </h2>
                      <div className="pt-3">
                        <PricePill product={product} theme={theme} size="sm" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LAYOUT 4 PRODUCTOS: Cuadrícula 2x2 estética */}
          {count >= 4 && (
            <div className="grid flex-1 grid-cols-2 grid-rows-2 gap-[30px]">
              {products.slice(0, 4).map((product) => (
                <div
                  key={product.id}
                  style={{
                    backgroundColor: theme.cardBg,
                    border: `4px solid ${theme.cardBorder}`,
                    borderRadius: '40px',
                    boxShadow: '0 20px 44px rgba(15, 23, 42, 0.18)',
                  }}
                  className="flex flex-col overflow-hidden p-[22px]"
                >
                  <div className="h-[370px] w-full overflow-hidden rounded-[26px] bg-slate-100">
                    <ProductPhoto product={product} className="h-full w-full" />
                  </div>
                  <div className="flex flex-1 flex-col justify-between pt-4">
                    <h2
                      style={{ color: theme.titleColor, fontSize: '31px', lineHeight: 1.2 }}
                      className="line-clamp-2 font-extrabold"
                    >
                      {product.nombre}
                    </h2>
                    <div className="pt-2">
                      <PricePill product={product} theme={theme} size="sm" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>

        {/* Pie de página CTA */}
        <footer className="relative z-10 flex justify-center">
          <div
            style={{
              backgroundColor: theme.footerBg,
              color: theme.footerText,
              fontSize: '34px',
              borderRadius: '9999px',
            }}
            className="flex items-center gap-4 px-12 py-6 font-extrabold tracking-tight shadow-lg"
          >
            <span>💬</span>
            <span>{footerText || 'Pide el tuyo por mensaje directo'}</span>
          </div>
        </footer>
      </div>
    );
  }
);
