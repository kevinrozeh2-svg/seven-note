import { getSupabaseClient, isSupabaseConfigured } from './supabase'
import { db } from '../db'
import { ensureDexieModulesMigrated } from './dexieModulesMigration'

export type MarketPriorityTone = 'success' | 'accent' | 'warning' | 'muted'
export type SeasonTierKey = 'alta' | 'media' | 'baja'
export type ListingTone = 'success' | 'accent' | 'muted'

export interface AirbnbMarket {
  id: string
  rank: number
  name: string
  subname: string
  region: string
  score: number
  annualRevenue: number
  revenueYoY: string
  revenueYoYPositive: boolean
  activeListings: number
  activeNote: string
  supplyDropPct: number
  adrLabel: string
  adrNumeric: number
  top25Range: string
  occupancyLabel: string
  occupancyNumeric: number
  leadsActive: number
  leadsDiscarded: number
  leadsSummary: string
  priority: string
  priorityTone: MarketPriorityTone
  guestProfile: string
  stayLength: string
  bookingWindow: string
  idealOffer: string
  advantages?: string
  operationalRisk: string
  mapX?: number
  mapY?: number
  labelX?: number
  labelY?: number
  presetAdr?: number
  presetOcc?: number
  presetOpex?: number
}

export type SubmarketRiskLevel = 'bajo' | 'medio' | 'alto'
export type SubmarketStatus = 'activo' | 'observacion' | 'excluido'

export interface AirbnbSubmarket {
  id: string
  marketId: string
  marketName: string
  name: string
  propertyTypes: string
  guestProfile: string
  targetAdrRange: string
  bookingDynamics: string
  activeLeads: number
  highlight?: string
  avgAdr?: number
  avgAdrLabel?: string
  targetAdrMin?: number
  targetAdrMax?: number
  adrGapNote?: string
  riskLevel?: SubmarketRiskLevel
  operationalRisk?: string
  autonomyNote?: string
  status?: SubmarketStatus
}

export interface AmenityPremium {
  id: string
  marketName: string
  label: string
  baseAdr: number
  premiumAdr: number
  premiumPctLabel: string
  barWidthPct: number
  tone: 'muted' | 'accent' | 'success'
  detail: string
}

export interface MarketComparisonRow {
  id: string
  metric: string
  leftMarket: string
  rightMarket: string
  leftValue: string
  rightValue: string
}

export interface MonthlySeasonalityPoint {
  month: string
  score: number
  tier: SeasonTierKey
  info: string
}

export interface SeasonTier {
  id: SeasonTierKey
  name: string
  months: string
  demand: string
  strategy: string
}

export interface AirbnbTopListing {
  id: string
  name: string
  marketId: string
  market: string
  beds: number
  guests: number
  rating: number
  reviews: number | null
  adr: number
  feat: string
  tone: ListingTone
  url?: string
  notes?: string
}

export interface OperationalRisk {
  id: string
  title: string
  description: string
  severity: 'high' | 'medium'
}

export interface ActionPlanPhase {
  id: string
  horizon: string
  title: string
  description: string
  status?: 'pending' | 'in_progress' | 'done'
}

export interface MethodologyItem {
  id: string
  title: string
  text: string
}

export interface CustomMarketNote {
  id: string
  title: string
  content: string
  updatedAt: number
}

export interface AirbnbMarketStudy {
  id: string
  title: string
  subtitle: string
  country: string
  preparedBy: string
  updatedLabel: string
  excludedMarketsNote: string
  submarketsFootnote: string
  executiveSummary: string[]
  methodology: MethodologyItem[]
  markets: AirbnbMarket[]
  submarkets: AirbnbSubmarket[]
  amenityPremiums: AmenityPremium[]
  marketComparisons: MarketComparisonRow[]
  monthlySeasonality: MonthlySeasonalityPoint[]
  seasonTiers: SeasonTier[]
  listings: AirbnbTopListing[]
  operationalRisks: OperationalRisk[]
  actionPlan: ActionPlanPhase[]
  customNotes: CustomMarketNote[]
  updatedAt: number
  updatedBy: string
}

export const DEFAULT_STUDY_ID = 'cuba-airdna-2026'
const STORAGE_KEY = 'seven_note_airbnb_market_study_v1'
const UPDATE_EVENT = 'seven-note:airbnb-market-updated'

export const DEFAULT_CUBA_AIRDNA_STUDY: AirbnbMarketStudy = {
  id: DEFAULT_STUDY_ID,
  title: 'Estudio de Mercado en Cuba (AirDNA)',
  subtitle: 'Top 5 Mercados — Varadero, La Habana, Cienfuegos, Trinidad y Viñales',
  country: 'Cuba',
  preparedBy: 'Juana (Estudio Seven)',
  updatedLabel: '20 de diciembre de 2026',
  excludedMarketsNote:
    'Precios promedio, percentiles y ocupación combinan datos públicos de AirDNA y AirROI. Pinar del Río Ciudad quedó fuera del Top 5 porque solo tiene 8 alojamientos activos y un techo de $50/noche.',
  submarketsFootnote:
    'Centro Habana (1 lead activo) figura en observación y Topes de Collantes (1 lead guardado en carpeta Viñales) incluye nota de exclusión geográfica. Quedan 9 leads de La Habana pendientes de confirmar barrio exacto en las tablas A7RBNB.',
  executiveSummary: [
    'Varadero (zona Cárdenas) lidera en ingreso promedio anual ($10,115 USD) y fue el mercado más firme del último año (solo salió el 22.4% de los alojamientos), mientras que La Habana sigue siendo la base principal del negocio por volumen (2,151 activos) y estabilidad durante los 12 meses. En los 5 mercados principales cerraron entre el 22% y el 67% de los anuncios en un año: quienes no tienen electricidad garantizada, agua estable o buenas fotos están saliendo del mercado, y los alojamientos preparados se quedan con la demanda.',
    'La segunda lección es no guiarse por el promedio general de cada ciudad. El promedio incluye cuartos básicos de $20 a $35 USD. En La Habana, la propiedad mediana cobra $46 a $48 USD por noche, pero el 25% mejor pagado cobra desde $90 USD y llena más de la mitad del año, y el 10% superior supera los $185 USD por noche con más del 74% de ocupación. Ese es el segmento real de Estudio Seven.'
  ],
  methodology: [
    {
      id: 'sources',
      title: 'Fuentes combinadas',
      text: 'Los ingresos anuales, la puntuación del mercado, la caída de competencia y los alojamientos líderes salen directo de nuestra consulta en AirDNA (diciembre 2026). Como el plan gratuito de AirDNA bloquea el precio promedio y la ocupación de toda la ciudad, completamos esos datos y los rangos de los mejores alojamientos con AirROI y cifras públicas de AirDNA.'
    },
    {
      id: 'varadero-scope',
      title: 'Aclaración sobre Varadero',
      text: 'En AirDNA, Varadero aparece agrupado dentro de Cárdenas (531 alojamientos activos, $10,115 USD al año). Al aislar solo la península de Varadero en AirROI aparecen unos 86 a 89 alojamientos activos, con precio promedio de $84 USD por noche, 31% de noches ocupadas y $5,859 USD al año en un anuncio típico, mientras que las casas enteras de playa cobran de $162 a $430 USD por noche.'
    },
    {
      id: 'contract-validation',
      title: 'Validación pendiente antes de cerrar contratos',
      text: 'Antes de firmar con un dueño puntual, el equipo debe revisar su calendario real en Airbnb a 30, 60 y 90 días para confirmar tarifas vigentes y disponibilidad real frente a sus 5 vecinos directos.'
    }
  ],
  markets: [
    {
      id: 'varadero',
      rank: 1,
      name: 'Varadero',
      subname: 'Zona Cárdenas (AirDNA)',
      region: 'Occidente · Matanzas',
      score: 69,
      annualRevenue: 10115,
      revenueYoY: '-15.6%',
      revenueYoYPositive: false,
      activeListings: 531,
      activeNote: '~88 en península',
      supplyDropPct: 22.4,
      adrLabel: '$84 USD',
      adrNumeric: 84,
      top25Range: '$162 a $430 USD (casas playa)',
      occupancyLabel: '31% a 32% (~115 días)',
      occupancyNumeric: 32,
      leadsActive: 0,
      leadsDiscarded: 0,
      leadsSummary: 'Aún sin tabla de prospección. Pendiente abrir prospección si el equipo aprueba operar en playa.',
      priority: 'Prioridad 2',
      priorityTone: 'accent',
      guestProfile: 'Familias y grupos internacionales que buscan alternativa privada al hotel todo incluido, más familias cubanas en verano.',
      stayLength: '4 a 7 noches',
      bookingWindow: '30 a 60+ días',
      idealOffer: 'Enfoque exclusivo en casas enteras cerca del mar o con piscina y paneles solares ($160 a $430/noche). Vía A solo con anfitrión local confiable o Vía B de relanzamiento.',
      advantages: '#1 en ingreso anual ($10,115/año), oferta más estable del Top 5 (-22.4%) y 0 leads activos en cartera (hueco comercial abierto).',
      operationalRisk: 'Logística a distancia desde La Habana y caída en meses de lluvia.',
      mapX: 290,
      mapY: 102,
      labelX: 290,
      labelY: 82,
      presetAdr: 210,
      presetOcc: 40,
      presetOpex: 550
    },
    {
      id: 'habana',
      rank: 2,
      name: 'La Habana',
      subname: 'Mercado Total',
      region: 'Occidente · Capital',
      score: 84,
      annualRevenue: 8228,
      revenueYoY: '-9.3%',
      revenueYoYPositive: false,
      activeListings: 2151,
      activeNote: '#1 en volumen del país',
      supplyDropPct: 38.9,
      adrLabel: '$45 a $48 USD (mediana)',
      adrNumeric: 47,
      top25Range: '$90+ USD (Top 10%: $185+)',
      occupancyLabel: '30% a 52% (Top 25%: 50%+)',
      occupancyNumeric: 45,
      leadsActive: 30,
      leadsDiscarded: 70,
      leadsSummary: '9 en Habana Vieja, 7 en Vedado, 1 en Miramar, 3 en Playa/Santa Fe, 1 en Centro Habana y 9 con barrio por confirmar.',
      priority: 'Prioridad 1 (Base)',
      priorityTone: 'success',
      guestProfile: 'Mezcla de turismo cultural, diáspora, ejecutivos, diplomáticos y trabajadores remotos todo el año (estabilidad 96/100).',
      stayLength: '3 a 5 noches (turismo) · 2 a 4 sem. (trabajo)',
      bookingWindow: '20 a 45 días',
      idealOffer: 'Vía A (Revenue Partner) para joyas con respaldo total; Vía B (Relaunch Pack) para dueños que solo necesitan fotos, anuncio y precios. Potencial $70 a $300+/noche.',
      advantages: '#1 en volumen (2,151 activos), máxima estabilidad todo el año (96/100), nota líder (84/100) y 30 leads ya en cartera.',
      operationalRisk: 'Apagones y fallas de agua o elevador en edificios altos.',
      mapX: 204,
      mapY: 112,
      labelX: 204,
      labelY: 92,
      presetAdr: 95,
      presetOcc: 55,
      presetOpex: 350
    },
    {
      id: 'cienfuegos',
      rank: 3,
      name: 'Cienfuegos',
      subname: 'Bahía y Centro Histórico',
      region: 'Centro-Sur · Cienfuegos',
      score: 71,
      annualRevenue: 4855,
      revenueYoY: '+5.4%',
      revenueYoYPositive: true,
      activeListings: 86,
      activeNote: 'Poca competencia activa',
      supplyDropPct: 54.5,
      adrLabel: '$49 a $53 USD',
      adrNumeric: 51,
      top25Range: '$100 a $347 USD (casas/grupos)',
      occupancyLabel: '22% (~80 días)',
      occupancyNumeric: 22,
      leadsActive: 3,
      leadsDiscarded: 0,
      leadsSummary: 'Casa Colonial Rooftop & Jacuzzi, Buena Vista H3 (electricidad destacada) y Palacio Barón Balbín.',
      priority: 'Prioridad 3',
      priorityTone: 'warning',
      guestProfile: 'Ciudad de paso entre La Habana y Trinidad, además de viajes de trabajo, con menos caída brusca en verano que Viñales.',
      stayLength: '1 a 3 noches',
      bookingWindow: '15 a 30 días',
      idealOffer: 'Única plaza con subida clara de ingresos (+5.4%). Enfoque en casas coloniales con terraza, piscina o electricidad garantizada ($60 a $150+/noche). Vía B o alianza de circuito.',
      advantages: 'Mayor crecimiento anual (+5.4% YoY), poca competencia activa (86 anuncios tras -54.5% purga) y menor caída en verano.',
      operationalRisk: 'Estadías cortas de 1 a 2 noches que aumentan rotación y costo de limpieza.',
      mapX: 384,
      mapY: 174,
      labelX: 384,
      labelY: 204,
      presetAdr: 95,
      presetOcc: 35,
      presetOpex: 275
    },
    {
      id: 'trinidad',
      rank: 4,
      name: 'Trinidad',
      subname: 'Casco Colonial y Playa',
      region: 'Centro-Sur · Sancti Spíritus',
      score: 70,
      annualRevenue: 4325,
      revenueYoY: '+2.1%',
      revenueYoYPositive: true,
      activeListings: 210,
      activeNote: 'Salieron 2/3 de anuncios',
      supplyDropPct: 65.4,
      adrLabel: '$36 a $45 USD',
      adrNumeric: 41,
      top25Range: '$80+ USD (Top 10%, piscina/luz)',
      occupancyLabel: '20% a 34% (Top 10%: 44%+)',
      occupancyNumeric: 27,
      leadsActive: 1,
      leadsDiscarded: 0,
      leadsSummary: 'Habitación con piscina privada/azotea (4.92★, ~$38.50/noche; requiere revisar si tiene más cuartos o casa completa).',
      priority: 'Selectivo',
      priorityTone: 'muted',
      guestProfile: 'Viajeros internacionales en circuito por Cuba (muchos europeos) concentrados en temporada seca.',
      stayLength: '2 a 3 noches',
      bookingWindow: '30 a 60 días',
      idealOffer: 'Solo entrar en casas completas con piscina y planta eléctrica 24 horas ($80 a $282/noche). Vía B o Vía A solo en propiedades de alto boleto.',
      advantages: 'Ingresos en expansión (+2.1% YoY), fuerte salida de rivales básicos (-65.4% purga) y primas altas en casas con piscina y luz 24h ($80–$282/n).',
      operationalRisk: 'Fuerte estacionalidad (septiembre cae a la mitad de marzo).',
      mapX: 462,
      mapY: 194,
      labelX: 468,
      labelY: 224,
      presetAdr: 140,
      presetOcc: 40,
      presetOpex: 425
    },
    {
      id: 'vinales',
      rank: 5,
      name: 'Viñales',
      subname: 'Valle y Cabañas',
      region: 'Occidente · Pinar del Río',
      score: 51,
      annualRevenue: 2678,
      revenueYoY: '-12.2%',
      revenueYoYPositive: false,
      activeListings: 148,
      activeNote: 'Mayor purga de oferta',
      supplyDropPct: 67.2,
      adrLabel: '$37 USD',
      adrNumeric: 37,
      top25Range: '$84 a $216 USD (cabañas/piscina)',
      occupancyLabel: '20% (~74 días)',
      occupancyNumeric: 20,
      leadsActive: 5,
      leadsDiscarded: 0,
      leadsSummary: 'Destacan Villaverde (100% solar, ~$65/noche) y Villa Hasta la Vista (4.99★). Nota: 1 prospecto está en Topes de Collantes.',
      priority: 'Selectivo',
      priorityTone: 'muted',
      guestProfile: 'Viajeros internacionales de naturaleza en circuito por Cuba (muchos europeos).',
      stayLength: '2 a 3 noches',
      bookingWindow: '30 a 60 días',
      idealOffer: 'Solo interesan cabañas únicas, energía solar o villas con piscina y vista al valle ($85 a $216/noche). Oferta ideal: Vía B (Relaunch Pack).',
      advantages: 'Mayor purga de rivales del país (-67.2% oferta) y tarifas de hasta 5.8x sobre la media ($37) en villas solares y cabañas únicas.',
      operationalRisk: 'Mercado tradicional golpeado (-67.2% oferta) y fuerte caída rural en verano/lluvias.',
      mapX: 108,
      mapY: 148,
      labelX: 102,
      labelY: 120,
      presetAdr: 120,
      presetOcc: 35,
      presetOpex: 300
    }
  ],
  submarkets: [
    {
      id: 'habana-vieja',
      marketId: 'habana',
      marketName: 'La Habana',
      name: 'Habana Vieja',
      propertyTypes: 'Apartamentos de 1 a 2 cuartos y casas coloniales restauradas',
      guestProfile: 'Turismo cultural y primer viaje a Cuba',
      targetAdrRange: '$60 a $130 USD/noche',
      avgAdr: 47,
      avgAdrLabel: 'Mediana Habana',
      targetAdrMin: 60,
      targetAdrMax: 130,
      adrGapNote: 'Diferencial de +$13 a +$83/n si ofrece diseño restaurado y respaldo.',
      bookingDynamics: 'Alta rotación todo el año por cercanía a plazas y restaurantes; más competencia de cuartos baratos.',
      activeLeads: 9,
      highlight: 'Alta rotación cultural',
      riskLevel: 'alto',
      operationalRisk: 'Edificios altos con fallas de elevador y baja presión de agua; cortes frecuentes.',
      autonomyNote: 'Cisterna + inversor/batería; evitar pisos altos sin elevador fiable.',
      status: 'activo'
    },
    {
      id: 'vedado',
      marketId: 'habana',
      marketName: 'La Habana',
      name: 'Vedado',
      propertyTypes: 'Apartamentos amplios de 2 a 3 cuartos, edificios modernos y terrazas',
      guestProfile: 'Viajeros independientes, trabajo remoto, diáspora y corporativos',
      targetAdrRange: '$65 a $150 USD/noche',
      avgAdr: 47,
      avgAdrLabel: 'Mediana Habana',
      targetAdrMin: 65,
      targetAdrMax: 150,
      adrGapNote: 'Entre +$18 y +$103/n sobre la mediana de la ciudad con estadías más largas.',
      bookingDynamics: 'Muy buena estabilidad fuera de temporada alta; mejor equilibrio entre precio y volumen para Estudio Seven.',
      activeLeads: 7,
      highlight: 'Mejor equilibrio precio/volumen',
      riskLevel: 'medio',
      operationalRisk: 'Edificios altos dependen de elevador y bombas de agua durante apagones.',
      autonomyNote: 'Inversor/batería + Wi-Fi estable y tanque de reserva.',
      status: 'activo'
    },
    {
      id: 'miramar',
      marketId: 'habana',
      marketName: 'La Habana',
      name: 'Miramar',
      propertyTypes: 'Casas grandes, villas con piscina, garaje y suites de 3 a 5 cuartos',
      guestProfile: 'Familias grandes, lujo, diplomáticos y grupos privados',
      targetAdrRange: '$120 a $480+ USD/noche',
      avgAdr: 47,
      avgAdrLabel: 'Mediana Habana',
      targetAdrMin: 120,
      targetAdrMax: 480,
      adrGapNote: 'Segmento 2.5x–10x la mediana; exige piscina y energía 24h real.',
      bookingDynamics: 'Menor volumen de anuncios, pero tarifas muy altas si cuenta con piscina y electricidad 24 horas.',
      activeLeads: 1,
      highlight: 'Segmento lujo / embajadas',
      riskLevel: 'bajo',
      operationalRisk: 'Mayor costo mensual de planta eléctrica/combustible y mantenimiento de piscina.',
      autonomyNote: 'Planta o solar 24h + garaje y personal de mantenimiento.',
      status: 'activo'
    },
    {
      id: 'playa-santafe',
      marketId: 'habana',
      marketName: 'La Habana',
      name: 'Playa / Santa Fe',
      propertyTypes: 'Casas frente al mar o con terraza/azotea con piscina',
      guestProfile: 'Grupos y viajeros que buscan mar cerca de la capital',
      targetAdrRange: '$90 a $250+ USD/noche',
      avgAdr: 47,
      avgAdrLabel: 'Mediana Habana',
      targetAdrMin: 90,
      targetAdrMax: 250,
      adrGapNote: 'Rango 1.9x–5.3x sobre la mediana si hay acceso directo al mar.',
      bookingDynamics: 'Fuera del núcleo urbano principal; solo conviene en propiedades muy visuales con transporte o vista directa al mar.',
      activeLeads: 3,
      highlight: 'Frente al mar cerca de capital',
      riskLevel: 'medio',
      operationalRisk: 'Distancia al centro histórico y corrosión salina en equipos exteriores.',
      autonomyNote: 'Respaldo eléctrico + coordinación de transporte privado.',
      status: 'activo'
    },
    {
      id: 'habana-centro-habana',
      marketId: 'habana',
      marketName: 'La Habana',
      name: 'Centro Habana',
      propertyTypes: 'Apartamentos antiguos, casonas multifamiliares y azoteas renovadas',
      guestProfile: 'Viajeros de presupuesto medio cerca de Habana Vieja y Vedado',
      targetAdrRange: '$45 a $95 USD/noche',
      avgAdr: 47,
      avgAdrLabel: 'Mediana Habana',
      targetAdrMin: 45,
      targetAdrMax: 95,
      adrGapNote: 'Techo estrecho vs. mediana; solo rentable si el inmueble es premium.',
      bookingDynamics: 'Prospecto suelto fuera del foco principal. Solo aceptar propiedades completamente renovadas, con calle segura y respaldo eléctrico.',
      activeLeads: 1,
      highlight: 'En observación · 1 lead',
      riskLevel: 'alto',
      operationalRisk: 'Cortes frecuentes de agua y luz, ruido nocturno y accesos irregulares.',
      autonomyNote: 'Obligatorio respaldo eléctrico + reserva de agua antes de captar.',
      status: 'observacion'
    },
    {
      id: 'varadero-peninsula',
      marketId: 'varadero',
      marketName: 'Varadero',
      name: 'Península de Varadero (Calle 1 a 60)',
      propertyTypes: 'Casas enteras frente al mar y apartamentos independientes a pasos de la arena',
      guestProfile: 'Familias y grupos internacionales que buscan privacidad en lugar de hotel todo incluido.',
      targetAdrRange: '$190 a $430 USD/noche',
      avgAdr: 84,
      avgAdrLabel: 'Media península',
      targetAdrMin: 190,
      targetAdrMax: 430,
      adrGapNote: 'Casas de playa cobran 2.3x–5.1x la media típica ($84/n).',
      bookingDynamics: 'Máxima demanda y precios de la zona; se camina entre playa, restaurantes y bares. Dominan casas de 2 a 6 cuartos cerca de la arena.',
      activeLeads: 0,
      highlight: 'Acceso directo a la playa',
      riskLevel: 'medio',
      operationalRisk: 'Logística a distancia desde La Habana y corrosión salina; caída en temporada de lluvias.',
      autonomyNote: 'Anfitrión local confiable + paneles solares o respaldo eléctrico.',
      status: 'activo'
    },
    {
      id: 'varadero-santa-marta',
      marketId: 'varadero',
      marketName: 'Varadero',
      name: 'Santa Marta',
      propertyTypes: 'Casas modernas y apartamentos amplios con patio o piscina',
      guestProfile: 'Viajeros atentos al presupuesto, familias cubanas en verano y estancias medias.',
      targetAdrRange: '$75 a $180 USD/noche',
      avgAdr: 84,
      avgAdrLabel: 'Media península',
      targetAdrMin: 75,
      targetAdrMax: 180,
      adrGapNote: 'Entrada bajo la media; supera +$96/n solo con piscina o casa amplia.',
      bookingDynamics: 'No se llega a pie a la arena, pero permite ofrecer casas más amplias y económicas a 5 minutos en auto de la playa.',
      activeLeads: 0,
      highlight: 'Buen precio cerca del mar',
      riskLevel: 'medio',
      operationalRisk: 'Dependencia de transporte o auto para llegar a la playa.',
      autonomyNote: 'Respaldo eléctrico + patio/piscina que compense no tener arena a pie.',
      status: 'activo'
    },
    {
      id: 'varadero-boca-cardenas',
      marketId: 'varadero',
      marketName: 'Varadero',
      name: 'Boca de Camarioca y Cárdenas',
      propertyTypes: 'Casas costeras con terraza en Boca y casas coloniales económicas en Cárdenas',
      guestProfile: 'Viajeros que buscan calma fuera de los hoteles (Boca) o inmersión local económica (Cárdenas).',
      targetAdrRange: '$50 a $150 USD/noche',
      avgAdr: 84,
      avgAdrLabel: 'Media Varadero/Cárd.',
      targetAdrMin: 50,
      targetAdrMax: 150,
      adrGapNote: 'Cárdenas empuja hacia abajo la media; solo Boca costera supera los $100/n.',
      bookingDynamics: 'Cárdenas baja el promedio general de Varadero en AirDNA; solo conviene mirar casas frente al mar en Boca con transporte fácil.',
      activeLeads: 0,
      highlight: 'Terrazas tranquilas al mar',
      riskLevel: 'medio',
      operationalRisk: 'Menor demanda internacional y transporte obligatorio hacia la península.',
      autonomyNote: 'Suministro eléctrico estable + traslado coordinado.',
      status: 'observacion'
    },
    {
      id: 'cienfuegos-centro',
      marketId: 'cienfuegos',
      marketName: 'Cienfuegos',
      name: 'Centro Histórico',
      propertyTypes: 'Casas coloniales de techos altos, patios interiores y azoteas cerca del Parque Martí',
      guestProfile: 'Turismo cultural, viajeros en ruta entre La Habana y Trinidad y viajes de trabajo.',
      targetAdrRange: '$55 a $140 USD/noche',
      avgAdr: 51,
      avgAdrLabel: 'Media Cienfuegos',
      targetAdrMin: 55,
      targetAdrMax: 140,
      adrGapNote: 'Entre +$4 y +$89/n sobre la media; el salto llega con azotea y luz.',
      bookingDynamics: 'Estadías cortas de 1 a 2 noches con mucha rotación; destaca la cercanía a pie a restaurantes, plazas y transporte.',
      activeLeads: 3,
      highlight: 'Alta rotación de circuito',
      riskLevel: 'medio',
      operationalRisk: 'Alta rotación (1–2 noches) eleva costos de limpieza; cortes de agua en horas pico.',
      autonomyNote: 'Respaldo eléctrico + operación de limpieza ágil.',
      status: 'activo'
    },
    {
      id: 'cienfuegos-punta-gorda',
      marketId: 'cienfuegos',
      marketName: 'Cienfuegos',
      name: 'Punta Gorda y Malecón',
      propertyTypes: 'Casas amplias, villas y apartamentos con terraza frente a la bahía',
      guestProfile: 'Grupos familiares, escapadas en pareja y viajeros que buscan calma y atardeceres.',
      targetAdrRange: '$80 a $345+ USD/noche',
      avgAdr: 51,
      avgAdrLabel: 'Media Cienfuegos',
      targetAdrMin: 80,
      targetAdrMax: 345,
      adrGapNote: 'Tarifas de 1.6x–6.8x la media en casas grandes frente a la bahía.',
      bookingDynamics: 'Zona más exclusiva y tranquila de la ciudad, a 25-30 minutos a pie del centro. Premia terrazas amplias y respaldo eléctrico.',
      activeLeads: 0,
      highlight: 'Vistas a la bahía',
      riskLevel: 'medio',
      operationalRisk: 'A 25–30 min a pie del centro; depende de transporte nocturno y suministro estable.',
      autonomyNote: 'Energía garantizada + contactos fijos de taxi/traslado.',
      status: 'activo'
    },
    {
      id: 'cienfuegos-rancho-luna',
      marketId: 'cienfuegos',
      marketName: 'Cienfuegos',
      name: 'Rancho Luna',
      propertyTypes: 'Casas de playa y bungalows independientes junto al mar Caribe',
      guestProfile: 'Buzos, familias y viajeros de descanso fuera de la ciudad.',
      targetAdrRange: '$60 a $130 USD/noche',
      avgAdr: 51,
      avgAdrLabel: 'Media Cienfuegos',
      targetAdrMin: 60,
      targetAdrMax: 130,
      adrGapNote: 'Prima modesta (+$9 a +$79/n); limitada por distancia a la ciudad.',
      bookingDynamics: 'A 15-20 km del centro; depende de taxi para salir a cenar. Solo atractiva para propiedades muy cuidadas cerca de la arena.',
      activeLeads: 0,
      highlight: 'Playa y buceo al sur',
      riskLevel: 'alto',
      operationalRisk: 'Aislamiento (15–20 km del centro), transporte dependiente de taxi y suministro irregular.',
      autonomyNote: 'Autonomía eléctrica/agua + servicio de alimentación o transporte.',
      status: 'observacion'
    },
    {
      id: 'trinidad-casco-historico',
      marketId: 'trinidad',
      marketName: 'Trinidad',
      name: 'Casco Histórico',
      propertyTypes: 'Casas coloniales restauradas con patio interior, azotea o piscina y planta eléctrica',
      guestProfile: 'Viajeros internacionales en circuito cultural, parejas y grupos en temporada seca.',
      targetAdrRange: '$80 a $280+ USD/noche',
      avgAdr: 41,
      avgAdrLabel: 'Media Trinidad',
      targetAdrMin: 80,
      targetAdrMax: 280,
      adrGapNote: 'Multiplica 2x–6.8x la media ($41/n) con piscina y planta 24h.',
      bookingDynamics: 'Concentra casi toda la demanda y los precios más altos. Aceptar estadías de 2 a 3 noches y tener electricidad 24 horas multiplica la tarifa.',
      activeLeads: 1,
      highlight: 'Núcleo colonial premium',
      riskLevel: 'medio',
      operationalRisk: 'Estacionalidad fuerte (sep cae a la mitad de mar) y acceso vehicular restringido en calles empedradas.',
      autonomyNote: 'Planta eléctrica 24h + cisterna + piscina privada.',
      status: 'activo'
    },
    {
      id: 'trinidad-la-boca',
      marketId: 'trinidad',
      marketName: 'Trinidad',
      name: 'La Boca',
      propertyTypes: 'Casas independientes con portal y vista al río o al mar a 10 minutos de la ciudad',
      guestProfile: 'Viajeros con auto rentado o que prefieren calma local lejos del centro.',
      targetAdrRange: '$50 a $120 USD/noche',
      avgAdr: 41,
      avgAdrLabel: 'Media Trinidad',
      targetAdrMin: 50,
      targetAdrMax: 120,
      adrGapNote: 'Diferencial moderado (+$9 a +$79/n) limitado por oferta nocturna.',
      bookingDynamics: 'Poca oferta nocturna y no es playa de baño ideal, pero funciona como base tranquila entre Trinidad y la costa.',
      activeLeads: 0,
      highlight: 'Pueblo costero tranquilo',
      riskLevel: 'alto',
      operationalRisk: 'Depende de transporte a Trinidad y tiene menor resiliencia en temporada baja.',
      autonomyNote: 'Respaldo eléctrico + aparcamiento para viajeros con auto.',
      status: 'observacion'
    },
    {
      id: 'trinidad-playa-ancon',
      marketId: 'trinidad',
      marketName: 'Trinidad',
      name: 'Playa Ancón y Casilda',
      propertyTypes: 'Escasas casas particulares en la península y alojamientos independientes en Casilda',
      guestProfile: 'Viajeros de sol y playa que priorizan arena cercana sobre vida nocturna.',
      targetAdrRange: '$65 a $150 USD/noche',
      avgAdr: 41,
      avgAdrLabel: 'Media Trinidad',
      targetAdrMin: 65,
      targetAdrMax: 150,
      adrGapNote: 'Rango 1.6x–3.7x la media, sujeto a ubicación real cerca de la arena.',
      bookingDynamics: 'En la península dominan hoteles estatales; conviene verificar la ubicación exacta en el mapa antes de captar o comparar precios.',
      activeLeads: 0,
      highlight: 'Cercanía a playa caribeña',
      riskLevel: 'medio',
      operationalRisk: 'Competencia de hoteles estatales y transporte necesario al casco colonial.',
      autonomyNote: 'Confirmar ubicación exacta en mapa + suministro estable.',
      status: 'observacion'
    },
    {
      id: 'vinales-valle-rural',
      marketId: 'vinales',
      marketName: 'Viñales',
      name: 'Valle y Fincas Rurales',
      propertyTypes: 'Villas con piscina, fincas con vista a los mogotes y casas con energía solar',
      guestProfile: 'Viajeros internacionales de naturaleza, senderismo y fotografía en circuito por Cuba.',
      targetAdrRange: '$85 a $216+ USD/noche',
      avgAdr: 37,
      avgAdrLabel: 'Media Viñales',
      targetAdrMin: 85,
      targetAdrMax: 216,
      adrGapNote: 'Sostiene 2.3x–5.8x la media rural ($37/n) con vista, piscina o solar.',
      bookingDynamics: 'Sostiene tarifas de más del doble sobre el promedio rural ($37 USD) cuando suma piscina, vista despejada y respaldo solar.',
      activeLeads: 4,
      highlight: 'Máximo valor por paisaje',
      riskLevel: 'alto',
      operationalRisk: 'Dependencia de transporte rural, conectividad limitada y caída brusca en verano/lluvias.',
      autonomyNote: 'Energía solar/inversor + suministro de agua y traslado coordinado.',
      status: 'activo'
    },
    {
      id: 'vinales-cabanas',
      marketId: 'vinales',
      marketName: 'Viñales',
      name: 'Cabañas y Bohíos Independientes',
      propertyTypes: 'Cabañas de madera o piedra y bohíos privados con porche y baño propio',
      guestProfile: 'Parejas y viajeros que buscan una experiencia distinta a un cuarto en casa de familia.',
      targetAdrRange: '$80 a $150 USD/noche',
      avgAdr: 37,
      avgAdrLabel: 'Media Viñales',
      targetAdrMin: 80,
      targetAdrMax: 150,
      adrGapNote: 'Entre 2.2x y 4.1x la media rural por efecto experiencia.',
      bookingDynamics: 'Alta valoración cuando ofrecen privacidad total, desayuno casero y autonomía eléctrica frente a apagones.',
      activeLeads: 0,
      highlight: 'Estadía única en pareja',
      riskLevel: 'alto',
      operationalRisk: 'Aislamiento y mayor sensibilidad a huracanes/lluvias fuertes.',
      autonomyNote: 'Autonomía eléctrica + servicio de desayuno y transporte.',
      status: 'activo'
    },
    {
      id: 'vinales-centro',
      marketId: 'vinales',
      marketName: 'Viñales',
      name: 'Centro del Pueblo',
      propertyTypes: 'Casas modernizadas con terraza en azotea cerca de la plaza, bares y transporte',
      guestProfile: 'Viajeros sin auto, presupuestos medios y estancias cortas de 1 a 2 noches.',
      targetAdrRange: '$45 a $95 USD/noche',
      avgAdr: 37,
      avgAdrLabel: 'Media Viñales',
      targetAdrMin: 45,
      targetAdrMax: 95,
      adrGapNote: 'Brecha pequeña (+$8 a +$58/n); alta competencia de cuartos baratos.',
      bookingDynamics: 'Más competencia de cuartos económicos y menos silencio nocturno; una terraza con vista al valle marca la diferencia.',
      activeLeads: 0,
      highlight: 'Acceso a pie a servicios',
      riskLevel: 'medio',
      operationalRisk: 'Ruido urbano y fuerte purga de anuncios básicos (-67.2% en Viñales).',
      autonomyNote: 'Respaldo eléctrico + terraza con vista para diferenciarse.',
      status: 'observacion'
    },
    {
      id: 'vinales-topes-collantes',
      marketId: 'vinales',
      marketName: 'Viñales',
      name: 'Topes de Collantes (excluido)',
      propertyTypes: 'Cabañas y eco-alojamientos de montaña (Sierra del Escambray, Sancti Spíritus)',
      guestProfile: 'Excursionistas de naturaleza y senderismo cercanos al circuito de Trinidad.',
      targetAdrRange: '$65 a $140 USD/noche (ref.)',
      avgAdr: 41,
      avgAdrLabel: 'Ref. Trinidad',
      targetAdrMin: 65,
      targetAdrMax: 140,
      adrGapNote: 'Referencia de Trinidad (no Viñales). Requiere reubicar el lead en CRM.',
      bookingDynamics: 'Nota de exclusión: 1 prospecto está guardado en la carpeta de Viñales, pero pertenece al macizo del Escambray (cerca de Trinidad), no a Pinar del Río.',
      activeLeads: 1,
      highlight: 'Excluido · Carpeta errónea',
      riskLevel: 'alto',
      operationalRisk: 'Acceso de montaña difícil, transporte escaso y red eléctrica/internet inestable.',
      autonomyNote: 'No captar salvo autonomía solar total y traslado asegurado.',
      status: 'excluido'
    }
  ],
  amenityPremiums: [
    {
      id: 'varadero-base',
      marketName: 'Varadero',
      label: 'Varadero · Referencia general península (AirROI)',
      baseAdr: 84,
      premiumAdr: 84,
      premiumPctLabel: 'Base',
      barWidthPct: 22,
      tone: 'muted',
      detail: 'Precio promedio típico en la península de Varadero ($84 USD/noche, 31% ocupación).'
    },
    {
      id: 'varadero-solar-pool',
      marketName: 'Varadero',
      label: 'Varadero · Paneles solares + piscina (4 cu.)',
      baseAdr: 84,
      premiumAdr: 206,
      premiumPctLabel: '+145% (+$122/n)',
      barWidthPct: 55,
      tone: 'success',
      detail: 'Muestra AirDNA: Four rooms families solar panel pool by request ($206.3/n, 96 reseñas, 4.9★).'
    },
    {
      id: 'varadero-seafront',
      marketName: 'Varadero',
      label: 'Varadero · Casa entera frente al mar (2–5 cu.)',
      baseAdr: 84,
      premiumAdr: 373,
      premiumPctLabel: '$316–$430 (hasta 5.1x)',
      barWidthPct: 100,
      tone: 'accent',
      detail: 'Muestra AirDNA: Casa Playa Varadero ($316.1/n, 2 cu.) y Casa Garcia Dihigo frente al mar ($430.3/n, 5 cu.).'
    },
    {
      id: 'habana-base',
      marketName: 'La Habana',
      label: 'Sin piscina ni electricidad 24h anunciada',
      baseAdr: 66,
      premiumAdr: 66,
      premiumPctLabel: 'Base',
      barWidthPct: 65,
      tone: 'muted',
      detail: 'Referencia base de propiedades comparables sin respaldo energético ni piscina.'
    },
    {
      id: 'habana-single',
      marketName: 'La Habana',
      label: 'Con electricidad 24h o piscina',
      baseAdr: 66,
      premiumAdr: 81,
      premiumPctLabel: '+22% (+$15/noche)',
      barWidthPct: 80,
      tone: 'accent',
      detail: 'Prima comprobada en muestra real de AirDNA en La Habana.'
    },
    {
      id: 'habana-combo',
      marketName: 'La Habana',
      label: 'Combinando piscina + electricidad 24h',
      baseAdr: 66,
      premiumAdr: 101,
      premiumPctLabel: '+53% (+$35/noche)',
      barWidthPct: 100,
      tone: 'success',
      detail: 'Máxima diferenciación competitiva en La Habana.'
    },
    {
      id: 'cienfuegos-base',
      marketName: 'Cienfuegos',
      label: 'Cienfuegos · Promedio general del mercado',
      baseAdr: 51,
      premiumAdr: 51,
      premiumPctLabel: 'Base',
      barWidthPct: 17,
      tone: 'muted',
      detail: 'Referencia media de Cienfuegos ($49 a $53 USD/noche, 22% ocupación).'
    },
    {
      id: 'cienfuegos-terrace',
      marketName: 'Cienfuegos',
      label: 'Cienfuegos · Terraza / vista mar / casa entera',
      baseAdr: 51,
      premiumAdr: 89,
      premiumPctLabel: '+75% ($58–$106/n)',
      barWidthPct: 30,
      tone: 'accent',
      detail: 'Muestra AirDNA: vista al mar ($58/n), casa entera 3 cu. ($104/n) y espacio entero ($106/n).'
    },
    {
      id: 'cienfuegos-groups',
      marketName: 'Cienfuegos',
      label: 'Cienfuegos · Respaldo eléctrico + grupos (7–8 cu.)',
      baseAdr: 51,
      premiumAdr: 307,
      premiumPctLabel: '$266–$347 (grupos)',
      barWidthPct: 82,
      tone: 'success',
      detail: 'Muestra AirDNA: casas completas de 7–8 cuartos en zona bahía ($266.4 a $346.9/n).'
    },
    {
      id: 'trinidad-combo',
      marketName: 'Trinidad',
      label: 'Casas con piscina y electricidad 24h',
      baseAdr: 41,
      premiumAdr: 123,
      premiumPctLabel: '~$107–$139 (casi 3x media)',
      barWidthPct: 92,
      tone: 'success',
      detail: 'Frente al promedio general de Trinidad ($36 a $45 USD/noche).'
    },
    {
      id: 'vinales-combo',
      marketName: 'Viñales',
      label: 'Cabañas/villas con vista al valle, piscina o solar',
      baseAdr: 37,
      premiumAdr: 150,
      premiumPctLabel: '$84–$216 (vs $37 media)',
      barWidthPct: 96,
      tone: 'accent',
      detail: 'Multiplicador superior a 2x–5x frente al cuarto tradicional rural.'
    }
  ],
  marketComparisons: [
    {
      id: 'channel',
      metric: 'Dónde se anuncian',
      leftMarket: 'La Habana',
      rightMarket: 'Varadero',
      leftValue: 'Casi el 100% depende solo de Airbnb',
      rightValue: 'Igual dependencia de una sola plataforma. Sumar reservas directas y canales alternativos protege los ingresos del dueño.'
    },
    {
      id: 'space-type',
      metric: 'Qué tipo de espacio se renta',
      leftMarket: 'La Habana',
      rightMarket: 'Varadero',
      leftValue: '61% casas o aptos enteros / 39% cuartos privados',
      rightValue: 'Las casas enteras frente al mar o con piscina y paneles solares dominan las tarifas altas ($194 a $430/noche).'
    },
    {
      id: 'bedrooms',
      metric: 'Cantidad de cuartos',
      leftMarket: 'La Habana',
      rightMarket: 'Varadero',
      leftValue: '58% de 1 cuarto / 26% de 2 cuartos / 16% de 3+ cuartos',
      rightValue: 'Predominan familias y grupos (4 a 6 cuartos), aunque una casa bien ubicada de 2 cuartos logra hasta $316/noche.'
    },
    {
      id: 'min-stay',
      metric: 'Mínimo de noches exigido',
      leftMarket: 'La Habana',
      rightMarket: 'Varadero',
      leftValue: '70% pide 30 noches o más / 23% pide mínimo 2 noches',
      rightValue: 'Aceptar estadías de 2 a 5 noches nos diferencia del 70% de anuncios bloqueados a un mes.'
    },
    {
      id: 'cancellation',
      metric: 'Política de cancelación',
      leftMarket: 'La Habana',
      rightMarket: 'Varadero',
      leftValue: '67% Flexible / 29% Moderada / 4% Estricta',
      rightValue: 'En mercados donde el viajero reserva con 30 a 60 días de antelación, dar cancelación flexible o moderada mejora la conversión.'
    }
  ],
  monthlySeasonality: [
    { month: 'Ene', score: 96, tier: 'alta', info: 'Pico de invierno. La Habana llega a ~38% media (top >70%). Alta demanda en Varadero y Trinidad.' },
    { month: 'Feb', score: 95, tier: 'alta', info: 'Temporada seca fuerte. Excelente ocupación para tarifas premium en el Top 5.' },
    { month: 'Mar', score: 94, tier: 'alta', info: 'Pico del año en Trinidad (~33% ocup., el doble que sep) y vacaciones de Canadá en Varadero.' },
    { month: 'Abr', score: 74, tier: 'media', info: 'Transición de salida de invierno. Aún buen flujo europeo en circuitos.' },
    { month: 'May', score: 48, tier: 'baja', info: 'Inicio de temporada baja y lluvias. Conviene flexibilizar estadía mínima.' },
    { month: 'Jun', score: 44, tier: 'baja', info: 'Valle en La Habana (~30% ocupación media). Enfoque corporativo y descuentos semanales.' },
    { month: 'Jul', score: 66, tier: 'media', info: 'Repunte de diáspora y familias cubanas en Varadero y casas con piscina.' },
    { month: 'Ago', score: 64, tier: 'media', info: 'Continúa demanda familiar y de playa; calor alto en destinos coloniales.' },
    { month: 'Sep', score: 38, tier: 'baja', info: 'Mes más flojo del año (Trinidad cae a ~17% ocupación). Riesgo de huracanes.' },
    { month: 'Oct', score: 58, tier: 'media', info: 'Recuperación gradual y entrada de reservas anticipadas para noviembre-diciembre.' },
    { month: 'Nov', score: 85, tier: 'alta', info: 'Arranque formal de temporada alta. Subir precios y cerrar calendario con anticipación.' },
    { month: 'Dic', score: 100, tier: 'alta', info: 'Pico máximo del año en Varadero y La Habana (Navidad y Fin de Año).' }
  ],
  seasonTiers: [
    {
      id: 'alta',
      name: 'Temporada alta',
      months: 'Noviembre a marzo (picos en dic, ene y mar)',
      demand:
        'Llegan viajeros de Europa y Norteamérica escapando del invierno. En La Habana la ocupación sube a ~38% en enero (los mejores pasan de 70%). En Trinidad, marzo genera el doble de ingresos por noche que septiembre (~33% de ocupación). En Varadero dominan Navidad, Fin de Año y marzo (vacaciones de Canadá).',
      strategy:
        'Subir tarifas entre 15% y 30%, exigir mínimo de 3 a 5 noches en fechas pico y priorizar reservas con 30 a 60 días de anticipación.'
    },
    {
      id: 'media',
      name: 'Temporada media',
      months: 'Abril, julio, agosto y octubre',
      demand:
        'Demanda moderada. En julio y agosto aparece un repunte de familias de la diáspora y turismo local hacia playa (Varadero) y casas con piscina.',
      strategy:
        'Mantener precio base competitivo, abrir estadías de 2 a 3 noches y lanzar promociones a familias para casas con piscina o cerca del mar.'
    },
    {
      id: 'baja',
      name: 'Temporada baja',
      months: 'Mayo, junio y septiembre',
      demand:
        'Calor fuerte, lluvias y temporada de huracanes. En La Habana la ocupación baja a ~30% en junio; en Trinidad cae a ~17% en septiembre; en Viñales baja con fuerza la demanda rural.',
      strategy:
        'Activar cancelación flexible, bajar el mínimo a 1 o 2 noches, ofrecer descuentos por semana (10% a 15%) y buscar huéspedes corporativos, diplomáticos o de estadía larga en La Habana.'
    }
  ],
  listings: [
    { id: 'lst-1', name: 'Casa Garcia Dihigo - Complete House Facing the Sea', marketId: 'varadero', market: 'Varadero', beds: 5, guests: 16, rating: 4.9, reviews: 113, adr: 430.3, feat: 'Frente al mar', tone: 'accent' },
    { id: 'lst-2', name: 'Casa Playa Varadero', marketId: 'varadero', market: 'Varadero', beds: 2, guests: 4, rating: 4.7, reviews: 20, adr: 316.1, feat: 'Playa · 2 cuartos', tone: 'accent' },
    { id: 'lst-3', name: 'Casa Arenas - Entire House', marketId: 'varadero', market: 'Varadero', beds: 4, guests: 8, rating: 5.0, reviews: null, adr: 291.0, feat: 'Casa entera', tone: 'muted' },
    { id: 'lst-4', name: 'Casa Marta and Tatilily & Tamy - 6 Rooms', marketId: 'varadero', market: 'Varadero', beds: 6, guests: 16, rating: 5.0, reviews: 8, adr: 252.5, feat: 'Grupos grandes', tone: 'muted' },
    { id: 'lst-5', name: 'Four rooms families solar panel pool by request', marketId: 'varadero', market: 'Varadero', beds: 4, guests: 10, rating: 4.9, reviews: 96, adr: 206.3, feat: 'Luz solar · Piscina', tone: 'success' },
    { id: 'lst-6', name: 'Daisys Hostel (family-friendly)', marketId: 'varadero', market: 'Varadero', beds: 4, guests: 12, rating: 5.0, reviews: null, adr: 194.0, feat: 'Familias', tone: 'muted' },
    { id: 'lst-7', name: 'El Balcon de Liberty - 4 Rooms + Wifi', marketId: 'varadero', market: 'Varadero', beds: 4, guests: 12, rating: 4.6, reviews: null, adr: 162.0, feat: 'Familias · Wi-Fi', tone: 'muted' },
    { id: 'lst-8', name: 'Benfast House VIP Plus +"The word is worth more"', marketId: 'habana', market: 'La Habana', beds: 5, guests: 10, rating: 5.0, reviews: 64, adr: 757.1, feat: 'Lujo', tone: 'accent' },
    { id: 'lst-9', name: 'Villa Belo Horizonte', marketId: 'habana', market: 'La Habana', beds: 4, guests: 8, rating: 4.9, reviews: null, adr: 480.0, feat: 'Villa entera', tone: 'muted' },
    { id: 'lst-10', name: 'Villa Marinera, free Wi-Fi, playground', marketId: 'habana', market: 'La Habana', beds: 5, guests: 10, rating: 4.8, reviews: 18, adr: 450.1, feat: 'Villa entera', tone: 'muted' },
    { id: 'lst-11', name: 'Luxury Villa W Miramar', marketId: 'habana', market: 'La Habana', beds: 4, guests: 8, rating: 4.9, reviews: 123, adr: 316.0, feat: 'Miramar · Lujo', tone: 'accent' },
    { id: 'lst-12', name: 'Oceanfront relaxation with energy support', marketId: 'habana', market: 'La Habana', beds: 4, guests: 8, rating: 4.9, reviews: null, adr: 291.0, feat: 'Luz 24h · Mar', tone: 'success' },
    { id: 'lst-13', name: 'Villa Mar Havana', marketId: 'habana', market: 'La Habana', beds: 5, guests: 15, rating: 4.3, reviews: null, adr: 289.0, feat: 'Grupos grandes', tone: 'muted' },
    { id: 'lst-14', name: "Marina's Suites", marketId: 'habana', market: 'La Habana', beds: 4, guests: 10, rating: 5.0, reviews: 64, adr: 272.3, feat: 'Suites', tone: 'muted' },
    { id: 'lst-15', name: 'Casa Ch! Miramar.', marketId: 'habana', market: 'La Habana', beds: 4, guests: 8, rating: 4.9, reviews: null, adr: 250.0, feat: 'Miramar', tone: 'muted' },
    { id: 'lst-16', name: 'Wonderful Penthouse with pool and light always', marketId: 'habana', market: 'La Habana', beds: 2, guests: 4, rating: 4.7, reviews: null, adr: 101.0, feat: 'Luz 24h · Piscina', tone: 'success' },
    { id: 'lst-17', name: 'Beautiful apartment overlooking the ocean and the city', marketId: 'habana', market: 'La Habana', beds: 2, guests: 4, rating: 4.8, reviews: null, adr: 78.0, feat: 'Vista al mar', tone: 'accent' },
    { id: 'lst-18', name: 'Villa Susana (Pool & Wifi)', marketId: 'habana', market: 'La Habana', beds: 2, guests: 4, rating: 4.9, reviews: null, adr: 71.0, feat: 'Piscina', tone: 'accent' },
    { id: 'lst-19', name: 'Gallery Miramar (Full Energy + Free WiFi + Parking)', marketId: 'habana', market: 'La Habana', beds: 2, guests: 4, rating: 4.9, reviews: null, adr: 70.0, feat: 'Luz 24h · Miramar', tone: 'success' },
    { id: 'lst-20', name: 'Industrial Plus, free WiFi, city views', marketId: 'habana', market: 'La Habana', beds: 2, guests: 4, rating: 4.6, reviews: null, adr: 61.0, feat: 'Buen diseño', tone: 'muted' },
    { id: 'lst-21', name: 'Vedado Forever Sea View Balcony Free WiFi', marketId: 'habana', market: 'La Habana', beds: 2, guests: 4, rating: 4.9, reviews: null, adr: 59.0, feat: 'Vedado · Mar', tone: 'muted' },
    { id: 'lst-22', name: 'Hostal Maikel (8 rooms)', marketId: 'cienfuegos', market: 'Cienfuegos', beds: 8, guests: 16, rating: 5.0, reviews: 3, adr: 346.9, feat: 'Grupos grandes', tone: 'muted' },
    { id: 'lst-23', name: 'Hostal Maikel House with 7 rooms', marketId: 'cienfuegos', market: 'Cienfuegos', beds: 7, guests: 15, rating: 5.0, reviews: 25, adr: 266.4, feat: 'Grupos grandes', tone: 'muted' },
    { id: 'lst-24', name: 'entire place (Cienfuegos)', marketId: 'cienfuegos', market: 'Cienfuegos', beds: 1, guests: 4, rating: 4.6, reviews: 11, adr: 106.1, feat: 'Espacio entero', tone: 'muted' },
    { id: 'lst-25', name: 'Casa Maikel (House with 3 bedrooms)', marketId: 'cienfuegos', market: 'Cienfuegos', beds: 3, guests: 7, rating: 4.8, reviews: null, adr: 104.0, feat: 'Casa entera', tone: 'muted' },
    { id: 'lst-26', name: 'Ocean view with the family', marketId: 'cienfuegos', market: 'Cienfuegos', beds: 2, guests: 5, rating: 4.9, reviews: null, adr: 58.0, feat: 'Vista al mar', tone: 'accent' },
    { id: 'lst-27', name: "Ana and David's independent apartment", marketId: 'cienfuegos', market: 'Cienfuegos', beds: 1, guests: 4, rating: 5.0, reviews: 1, adr: 56.0, feat: 'Espacio entero', tone: 'muted' },
    { id: 'lst-28', name: 'Casa Zenia Ana Luxury In the heart of the old town', marketId: 'trinidad', market: 'Trinidad', beds: 4, guests: 9, rating: 4.9, reviews: 34, adr: 282.4, feat: 'Lujo · Centro', tone: 'accent' },
    { id: 'lst-29', name: '10 Rooms (Trinidad)', marketId: 'trinidad', market: 'Trinidad', beds: 10, guests: 16, rating: 5.0, reviews: 1, adr: 233.5, feat: 'Grupos grandes', tone: 'muted' },
    { id: 'lst-30', name: 'Families, groups. Pool, kitchen, 24-hour electricity', marketId: 'trinidad', market: 'Trinidad', beds: 5, guests: 15, rating: 5.0, reviews: 5, adr: 138.7, feat: 'Luz 24h · Piscina', tone: 'success' },
    { id: 'lst-31', name: 'Ideal: Families, groups. Pool, 24-hour electricity', marketId: 'trinidad', market: 'Trinidad', beds: 5, guests: 15, rating: 5.0, reviews: 7, adr: 136.6, feat: 'Luz 24h · Piscina', tone: 'success' },
    { id: 'lst-32', name: '5 bedrooms, 16 people, swimming pool, generator, Wi-Fi', marketId: 'trinidad', market: 'Trinidad', beds: 5, guests: 16, rating: 0, reviews: null, adr: 107.0, feat: 'Luz 24h · Piscina', tone: 'success' },
    { id: 'lst-33', name: 'Love Suite with balcony', marketId: 'trinidad', market: 'Trinidad', beds: 1, guests: 2, rating: 0, reviews: null, adr: 82.0, feat: 'Parejas', tone: 'muted' },
    { id: 'lst-34', name: "The hermit's balcony for small groups", marketId: 'vinales', market: 'Viñales', beds: 3, guests: 10, rating: 4.9, reviews: 42, adr: 216.1, feat: 'Vista al valle', tone: 'accent' },
    { id: 'lst-35', name: 'Crepúsculo 2 bedrooms | Private Pool | Valley View', marketId: 'vinales', market: 'Viñales', beds: 2, guests: 8, rating: 5.0, reviews: 1, adr: 179.8, feat: 'Piscina · Valle', tone: 'accent' },
    { id: 'lst-36', name: "Villa 'Hasta la Vista' house", marketId: 'vinales', market: 'Viñales', beds: 2, guests: 5, rating: 5.0, reviews: 3, adr: 121.6, feat: 'Villa entera', tone: 'muted' },
    { id: 'lst-37', name: 'Nuit insolite: Cabaña Mía (2)', marketId: 'vinales', market: 'Viñales', beds: 1, guests: 5, rating: 5.0, reviews: 100, adr: 84.3, feat: 'Cabaña única', tone: 'accent' }
  ],
  operationalRisks: [
    {
      id: 'electricity',
      title: 'Electricidad y gasto de combustible',
      description:
        'Sin planta eléctrica, batería o paneles solares, una propiedad pierde reservas y recibe malas reseñas. Pero operar planta consume diésel o gasolina y mantenimiento mensual que sale del bolsillo del dueño.',
      severity: 'high'
    },
    {
      id: 'water-elevators',
      title: 'Agua y elevadores',
      description:
        'En La Habana Vieja y Vedado, la falta de agua o un elevador roto en pisos altos puede obligar a pausar el calendario completo (como ya ocurrió con Bamboo Penthouse).',
      severity: 'high'
    },
    {
      id: 'flights-hurricanes',
      title: 'Vuelos y temporada de huracanes',
      description:
        'Menos frecuencias aéreas o alertas climáticas entre junio y octubre golpean de golpe la ocupación, sobre todo en playa (Varadero) y destinos rurales (Viñales).',
      severity: 'medium'
    },
    {
      id: 'fees-payouts',
      title: 'Comisiones y cobros internacionales',
      description:
        'Las comisiones de Airbnb (3% en tarifa dividida o ~15% en tarifa única para el anfitrión) más el costo de mover fondos internacionales reducen el ingreso real. Por eso la calculadora separa ingreso bruto y ganancia neta estimada.',
      severity: 'medium'
    }
  ],
  actionPlan: [
    {
      id: 'plan-30',
      horizon: 'Días 1 a 30',
      title: 'Foco La Habana',
      description:
        'Auditar anfitrión, electricidad 24h y tarifas en vivo (a 30, 60 y 90 días) de los 11 favoritos nuevos de La Habana, priorizando primero los 4 que ya anuncian respaldo energético. Contactar a los 10 mejores independientes de Vedado, Habana Vieja y Miramar con propuesta Vía A o Vía B.',
      status: 'in_progress'
    },
    {
      id: 'plan-60',
      horizon: 'Días 31 a 60',
      title: 'Validación de expansión',
      description:
        'Si el equipo aprueba playa, prospectar los primeros 10 independientes de Varadero (casas enteras cerca del mar o con paneles solares). En paralelo, auditar los 3 prospectos de Cienfuegos y Villaverde en Viñales para oferta rápida Vía B (Relaunch Pack).',
      status: 'pending'
    },
    {
      id: 'plan-90',
      horizon: 'Días 61 a 90',
      title: 'Seguimiento mensual',
      description:
        'Medir tres indicadores simples cada mes: cantidad de dueños contactados, tasa de reuniones presenciales cerradas e ingreso neto real por propiedad gestionada frente al promedio de su barrio.',
      status: 'pending'
    }
  ],
  customNotes: [],
  updatedAt: 1797789134049,
  updatedBy: 'Juana (Estudio Seven)'
}

export function normalizeAirbnbMarketStudy(raw: any): AirbnbMarketStudy {
  if (!raw || typeof raw !== 'object') return DEFAULT_CUBA_AIRDNA_STUDY
  return {
    ...DEFAULT_CUBA_AIRDNA_STUDY,
    ...raw,
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : DEFAULT_STUDY_ID,
    executiveSummary: Array.isArray(raw.executiveSummary) && raw.executiveSummary.length
      ? raw.executiveSummary
      : DEFAULT_CUBA_AIRDNA_STUDY.executiveSummary,
    methodology: Array.isArray(raw.methodology) && raw.methodology.length
      ? raw.methodology
      : DEFAULT_CUBA_AIRDNA_STUDY.methodology,
    markets: Array.isArray(raw.markets) && raw.markets.length
      ? raw.markets
      : DEFAULT_CUBA_AIRDNA_STUDY.markets,
    submarkets: Array.isArray(raw.submarkets)
      ? raw.submarkets
      : DEFAULT_CUBA_AIRDNA_STUDY.submarkets,
    amenityPremiums: Array.isArray(raw.amenityPremiums)
      ? raw.amenityPremiums
      : DEFAULT_CUBA_AIRDNA_STUDY.amenityPremiums,
    marketComparisons: Array.isArray(raw.marketComparisons)
      ? raw.marketComparisons
      : DEFAULT_CUBA_AIRDNA_STUDY.marketComparisons,
    monthlySeasonality: Array.isArray(raw.monthlySeasonality) && raw.monthlySeasonality.length
      ? raw.monthlySeasonality
      : DEFAULT_CUBA_AIRDNA_STUDY.monthlySeasonality,
    seasonTiers: Array.isArray(raw.seasonTiers) && raw.seasonTiers.length
      ? raw.seasonTiers
      : DEFAULT_CUBA_AIRDNA_STUDY.seasonTiers,
    listings: Array.isArray(raw.listings)
      ? raw.listings
      : DEFAULT_CUBA_AIRDNA_STUDY.listings,
    operationalRisks: Array.isArray(raw.operationalRisks)
      ? raw.operationalRisks
      : DEFAULT_CUBA_AIRDNA_STUDY.operationalRisks,
    actionPlan: Array.isArray(raw.actionPlan)
      ? raw.actionPlan
      : DEFAULT_CUBA_AIRDNA_STUDY.actionPlan,
    customNotes: Array.isArray(raw.customNotes) ? raw.customNotes : [],
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : 'Equipo'
  }
}

let airbnbMemoryCache: AirbnbMarketStudy | null = null
let airbnbHydrated = false

export function loadAirbnbMarketStudy(): AirbnbMarketStudy {
  if (airbnbMemoryCache) return airbnbMemoryCache
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
    const parsed = raw ? normalizeAirbnbMarketStudy(JSON.parse(raw)) : DEFAULT_CUBA_AIRDNA_STUDY
    airbnbMemoryCache = parsed
    if (!airbnbHydrated && typeof window !== 'undefined') {
      void hydrateAirbnbMarketStudyFromDexie()
    }
    return parsed
  } catch {
    return DEFAULT_CUBA_AIRDNA_STUDY
  }
}

export async function hydrateAirbnbMarketStudyFromDexie(
  studyId = DEFAULT_STUDY_ID
): Promise<AirbnbMarketStudy> {
  await ensureDexieModulesMigrated()
  try {
    const row = await db.airbnbStudies.get(studyId)
    if (row?.payload) {
      const normalized = normalizeAirbnbMarketStudy(row.payload)
      airbnbMemoryCache = normalized
      airbnbHydrated = true
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: normalized }))
      }
      return normalized
    }
  } catch {
    // ignore
  }
  airbnbHydrated = true
  return airbnbMemoryCache || DEFAULT_CUBA_AIRDNA_STUDY
}

export function saveAirbnbMarketStudy(
  study: AirbnbMarketStudy,
  options: { fromRemote?: boolean } = {}
): void {
  const normalized = normalizeAirbnbMarketStudy(study)
  airbnbMemoryCache = normalized
  airbnbHydrated = true

  void db.airbnbStudies
    .put({
      id: normalized.id || DEFAULT_STUDY_ID,
      payload: normalized,
      updatedAt: normalized.updatedAt || Date.now(),
      syncStatus: options.fromRemote ? 'synced' : 'pending'
    })
    .catch((err) => {
      console.warn('[AirbnbMarket] Dexie persist error:', err)
    })

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: normalized }))
  }
}

export async function flushPendingAirbnbStudies(): Promise<number> {
  if (!isSupabaseConfigured()) return 0
  const supabase = getSupabaseClient()
  if (!supabase) return 0

  await ensureDexieModulesMigrated()
  const pending = await db.airbnbStudies.where('syncStatus').equals('pending').toArray()
  let pushed = 0
  for (const row of pending) {
    const { error } = await supabase.from('airbnb_market_studies').upsert(
      {
        id: row.id,
        payload: row.payload,
        updated_at: new Date(row.updatedAt || Date.now()).toISOString()
      },
      { onConflict: 'id' }
    )
    if (!error) {
      await db.airbnbStudies.update(row.id, { syncStatus: 'synced' })
      pushed += 1
    }
  }
  return pushed
}

export async function syncPullAirbnbMarketStudy(
  studyId = DEFAULT_STUDY_ID
): Promise<AirbnbMarketStudy | null> {
  await hydrateAirbnbMarketStudyFromDexie(studyId)
  if (!isSupabaseConfigured()) return airbnbMemoryCache
  const supabase = getSupabaseClient()
  if (!supabase) return airbnbMemoryCache

  try {
    await flushPendingAirbnbStudies()

    const { data, error } = await supabase
      .from('airbnb_market_studies')
      .select('id, payload, updated_at')
      .eq('id', studyId)
      .maybeSingle()

    if (error) {
      console.warn('[AirbnbMarket] Pull error:', error.message)
      return airbnbMemoryCache
    }

    if (!data?.payload) {
      await syncPushAirbnbMarketStudy(DEFAULT_CUBA_AIRDNA_STUDY)
      return DEFAULT_CUBA_AIRDNA_STUDY
    }

    const normalized = normalizeAirbnbMarketStudy(data.payload)
    saveAirbnbMarketStudy(normalized, { fromRemote: true })
    return normalized
  } catch (err) {
    console.warn('[AirbnbMarket] Pull exception:', err)
    return airbnbMemoryCache
  }
}

export async function syncPushAirbnbMarketStudy(study: AirbnbMarketStudy): Promise<boolean> {
  const normalized = normalizeAirbnbMarketStudy(study)
  saveAirbnbMarketStudy(normalized, { fromRemote: false })

  if (!isSupabaseConfigured()) return false
  const supabase = getSupabaseClient()
  if (!supabase) return false

  try {
    const { error } = await supabase.from('airbnb_market_studies').upsert(
      {
        id: normalized.id || DEFAULT_STUDY_ID,
        payload: normalized,
        updated_at: new Date(normalized.updatedAt || Date.now()).toISOString()
      },
      { onConflict: 'id' }
    )
    if (error) {
      console.warn('[AirbnbMarket] Push error:', error.message)
      return false
    }
    await db.airbnbStudies.update(normalized.id || DEFAULT_STUDY_ID, { syncStatus: 'synced' }).catch(() => {})
    return true
  } catch (err) {
    console.warn('[AirbnbMarket] Push exception:', err)
    return false
  }
}

export function subscribeAirbnbMarketStudy(
  onUpdate: (study: AirbnbMarketStudy) => void,
  studyId = DEFAULT_STUDY_ID
): () => void {
  const handleLocal = (e: Event) => {
    const custom = e as CustomEvent<AirbnbMarketStudy>
    if (custom.detail) {
      onUpdate(normalizeAirbnbMarketStudy(custom.detail))
    } else {
      onUpdate(loadAirbnbMarketStudy())
    }
  }
  window.addEventListener(UPDATE_EVENT, handleLocal)
  void hydrateAirbnbMarketStudyFromDexie(studyId)

  let channel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient()
    if (supabase) {
      channel = supabase
        .channel(`airbnb_market_studies_${studyId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'airbnb_market_studies',
            filter: `id=eq.${studyId}`
          },
          (payload: any) => {
            if (payload?.new?.payload) {
              const normalized = normalizeAirbnbMarketStudy(payload.new.payload)
              airbnbMemoryCache = normalized
              void db.airbnbStudies
                .put({
                  id: normalized.id || studyId,
                  payload: normalized,
                  updatedAt: normalized.updatedAt || Date.now(),
                  syncStatus: 'synced'
                })
                .catch(() => {})
              onUpdate(normalized)
            }
          }
        )
        .subscribe()
    }
  }

  return () => {
    window.removeEventListener(UPDATE_EVENT, handleLocal)
    if (channel) {
      const supabase = getSupabaseClient()
      supabase?.removeChannel(channel)
    }
  }
}
