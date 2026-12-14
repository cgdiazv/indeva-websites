export interface WeeklyTipPoint {
  heading: string;
  body: string;
}

export interface WeeklyTipEpisode {
  id: string;
  weekNumber: number;
  categoryEn: string;
  categoryEs: string;
  subjectEn: string;
  subjectEs: string;
  headlineEn: string;
  headlineEs: string;
  introEn: string;
  introEs: string;
  tipsEn: WeeklyTipPoint[];
  tipsEs: WeeklyTipPoint[];
  actionStepEn: string;
  actionStepEs: string;
  ctaLabelEn: string;
  ctaLabelEs: string;
  ctaTarget: 'portal' | 'website' | 'request_update';
}

export interface WeeklyTipsConfig {
  enabled: boolean;
  nextEpisodeIndex: number;
  lastSentAt?: string;
  lastSentEpisodeId?: string;
  updatedAt: string;
}

export interface WeeklyTipsRecipient {
  email: string;
  customerName: string;
  primaryDomain: string;
  domains: string[];
  unsubscribed: boolean;
  unsubscribedAt?: string;
}

export interface WeeklyTipsDispatchLog {
  id: string;
  episodeId: string;
  weekNumber: number;
  subject: string;
  trigger: 'manual' | 'cron';
  sentAt: string;
  totalEligible: number;
  sentCount: number;
  failedCount: number;
  skippedCount: number;
  errors: Array<{ email: string; error: string }>;
}

export const DEFAULT_WEEKLY_TIPS_EPISODES: WeeklyTipEpisode[] = [
  {
    id: 'week-1-lead-machine',
    weekNumber: 1,
    categoryEn: 'Conversion Essentials',
    categoryEs: 'Esenciales de Conversión',
    subjectEn: 'Turn your website into a 24/7 lead machine',
    subjectEs: 'Convierte tu sitio web en un motor de clientes 24/7',
    headlineEn: 'The 5-Second Test That Brings More Calls & Quotes',
    headlineEs: 'La Prueba de 5 Segundos para Recibir Más Llamadas y Cotizaciones',
    introEn:
      'Most visitors decide in under 5 seconds whether to contact your business or hit the Back button. Here are three quick ways to make {{domain}} convert more visitors into real clients this week:',
    introEs:
      'La mayoría de los visitantes deciden en menos de 5 segundos si contactar a tu negocio o salir de la página. Aquí tienes tres mejoras prácticas para que {{domain}} convierta más visitas en clientes reales esta semana:',
    tipsEn: [
      {
        heading: 'Make your main offer crystal clear at the top',
        body: 'Ensure the very first screen on mobile clearly states what you do, who you serve, and the area you cover—without requiring visitors to scroll.',
      },
      {
        heading: 'Use one primary call-to-action button',
        body: 'Direct visitors to one clear next step (Call Now, Request a Free Quote, or Message on WhatsApp) so they never hesitate about how to reach you.',
      },
      {
        heading: 'Check your website on your own phone today',
        body: 'Over 70% of local searches happen on mobile. Tap your phone number and contact form on {{domain}} to confirm everything feels effortless.',
      },
    ],
    tipsEs: [
      {
        heading: 'Deja clara tu oferta principal desde el primer segundo',
        body: 'Asegúrate de que la primera pantalla en celular explique claramente qué haces, a quién ayudas y en qué zona trabajas, sin que el visitante tenga que desplazarse.',
      },
      {
        heading: 'Destaca un botón principal de acción',
        body: 'Guía al cliente a un paso claro (Llamar ahora, Pedir cotización o Enviar WhatsApp) para que nunca dude cómo contactarte.',
      },
      {
        heading: 'Revisa tu sitio web desde tu propio celular hoy',
        body: 'Más del 70% de las búsquedas locales ocurren en móvil. Prueba tu número de teléfono y formulario en {{domain}} para confirmar que todo sea rápido y sencillo.',
      },
    ],
    actionStepEn:
      'Open {{domain}} on your phone for 2 minutes. If you want us to sharpen your headline, phone button, or contact form, submit a quick request inside your Indeva Client Portal.',
    actionStepEs:
      'Abre {{domain}} en tu celular durante 2 minutos. Si deseas ajustar tu titular, botón de llamada o formulario, envíanos una solicitud rápida desde tu Portal de Clientes de Indeva.',
    ctaLabelEn: 'Request a Quick Website Update',
    ctaLabelEs: 'Solicitar Actualización en el Portal',
    ctaTarget: 'portal',
  },
  {
    id: 'week-2-google-business-profile',
    weekNumber: 2,
    categoryEn: 'Local SEO & Visibility',
    categoryEs: 'SEO Local y Visibilidad',
    subjectEn: 'Double your Google visibility by pairing your site with Google Business',
    subjectEs: 'Duplica tu visibilidad en Google conectando tu sitio con Google Business',
    headlineEn: 'Make Google Maps Work Hand-in-Hand With {{domain}}',
    headlineEs: 'Haz Que Google Maps Trabaje de la Mano con {{domain}}',
    introEn:
      'Your website and your Google Business Profile amplify each other. When both share consistent, updated details, Google rewards your business with higher local rankings and more calls.',
    introEs:
      'Tu sitio web y tu Perfil de Negocio en Google se potencian mutuamente. Cuando ambos muestran información consistente y actualizada, Google te premia con mejor posicionamiento local y más llamadas.',
    tipsEn: [
      {
        heading: 'Confirm your exact website URL is linked',
        body: 'Check that your Google Business Profile points directly to https://{{domain}} so every Google Maps searcher can inspect your full services.',
      },
      {
        heading: 'Match your Name, Address, Phone & Hours everywhere',
        body: 'Consistent contact details between Google and {{domain}} build strong local search trust and prevent missed calls.',
      },
      {
        heading: 'Upload 2–3 real project photos each month',
        body: 'Fresh photos signal to Google—and customers—that your business is active, reliable, and ready to take on new work.',
      },
    ],
    tipsEs: [
      {
        heading: 'Confirma que tu enlace web exacto esté conectado',
        body: 'Verifica que tu Perfil de Google Business apunte directamente a https://{{domain}} para que cada persona en Google Maps vea todos tus servicios.',
      },
      {
        heading: 'Mantén idénticos tu Nombre, Dirección, Teléfono y Horario',
        body: 'Tener los mismos datos en Google y en {{domain}} fortalece tu posicionamiento local y evita llamadas perdidas.',
      },
      {
        heading: 'Sube 2 o 3 fotos reales de tus trabajos cada mes',
        body: 'Las fotos recientes le indican a Google —y a tus clientes— que tu negocio está activo, confiable y listo para atenderlos.',
      },
    ],
    actionStepEn:
      'Search your business name on Google today and verify your website link and hours. Need your website hours or service areas updated to match? Let us know in your Client Portal.',
    actionStepEs:
      'Busca el nombre de tu negocio en Google hoy y verifica tu enlace web y horarios. ¿Necesitas actualizar horarios o zonas de servicio en tu sitio? Escríbenos desde tu Portal de Clientes.',
    ctaLabelEn: 'Open Your Client Portal',
    ctaLabelEs: 'Abrir Portal de Clientes',
    ctaTarget: 'portal',
  },
  {
    id: 'week-3-reviews-and-real-photos',
    weekNumber: 3,
    categoryEn: 'Trust & Social Proof',
    categoryEs: 'Confianza y Prueba Social',
    subjectEn: 'The fastest way to build instant trust on your website',
    subjectEs: 'La forma más rápida de generar confianza inmediata en tu sitio web',
    headlineEn: 'Real Reviews & Real Photos Beat Generic Stock Images Every Time',
    headlineEs: 'Reseñas Reales y Fotos Propias Superan Siempre a las Fotos Genéricas',
    introEn:
      'Before someone calls or requests a quote from {{domain}}, they want proof that real people trust you. Adding fresh reviews and authentic work photos is one of the highest-ROI improvements you can make.',
    introEs:
      'Antes de que alguien llame o pida una cotización en {{domain}}, busca pruebas de que otros clientes confían en ti. Agregar reseñas recientes y fotos auténticas de tu trabajo es una de las mejoras más rentables.',
    tipsEn: [
      {
        heading: 'Ask for a review the moment a client is happiest',
        body: 'Send a short thank-you text with your Google review link right after delivering a finished job—response rates are 3x higher on the same day.',
      },
      {
        heading: 'Feature your best 3–5 reviews on your homepage',
        body: 'Highlight reviews that mention specific results, speed, or friendliness so new visitors immediately see what working with you feels like.',
      },
      {
        heading: 'Snap clean before-and-after or team photos',
        body: 'Even crisp smartphone photos of your real work, equipment, or team create far stronger credibility than stock photography.',
      },
    ],
    tipsEs: [
      {
        heading: 'Pide una reseña en el momento en que el cliente está más feliz',
        body: 'Envía un mensaje corto de agradecimiento con tu enlace de reseñas de Google justo al terminar el trabajo; ese mismo día responden 3 veces más.',
      },
      {
        heading: 'Muestra tus mejores 3 a 5 reseñas en la página principal',
        body: 'Destaca comentarios que mencionen resultados concretos, rapidez o buena atención para que nuevos visitantes sientan seguridad inmediata.',
      },
      {
        heading: 'Toma fotos claras de antes y después o de tu equipo',
        body: 'Incluso fotos bien iluminadas tomadas con tu celular generan mucha más credibilidad que imágenes genéricas de archivo.',
      },
    ],
    actionStepEn:
      'Gather 3 recent photos or 2 new customer testimonials and send them to us via your Client Portal—we will format and publish them neatly on {{domain}}.',
    actionStepEs:
      'Reúne 3 fotos recientes o 2 nuevos testimonios de clientes y envíanoslos desde tu Portal de Clientes; nosotros los optimizamos y publicamos en {{domain}}.',
    ctaLabelEn: 'Send New Photos or Reviews',
    ctaLabelEs: 'Enviar Fotos o Reseñas Nuevas',
    ctaTarget: 'portal',
  },
  {
    id: 'week-4-business-email-credibility',
    weekNumber: 4,
    categoryEn: 'Brand Authority',
    categoryEs: 'Autoridad de Marca',
    subjectEn: 'Why sending quotes from @{{domain}} closes more deals',
    subjectEs: 'Por qué enviar cotizaciones desde @{{domain}} cierra más ventas',
    headlineEn: 'Turn Every Email You Send Into Brand Credibility',
    headlineEs: 'Convierte Cada Correo Que Envías en Credibilidad Para Tu Marca',
    introEn:
      'Every estimate, invoice, and follow-up email shapes how clients judge your professionalism. Using your branded @{{domain}} email address—already included with your Indeva hosting—instantly elevates your brand.',
    introEs:
      'Cada cotización, factura o correo de seguimiento refleja el nivel de profesionalismo de tu negocio. Usar tu correo corporativo @{{domain}} —ya incluido en tu hosting de Indeva— eleva tu marca al instante.',
    tipsEn: [
      {
        heading: 'Send quotes and invoices from your @{{domain}} inbox',
        body: 'Clients trust branded business addresses far more than free personal accounts, and your domain stays top of mind on every reply.',
      },
      {
        heading: 'Sync your business email to your phone in 1 minute',
        body: 'Open your Indeva Client Portal → Email & Webmail to access Webmail, manage mailboxes, or download the 1-click iPhone/Mac setup profile.',
      },
      {
        heading: 'Add a clean signature with your website link',
        body: 'Include your name, phone number, and https://{{domain}} at the bottom of every email so recipients can visit your site with a single tap.',
      },
    ],
    tipsEs: [
      {
        heading: 'Envía cotizaciones y facturas desde tu correo @{{domain}}',
        body: 'Los clientes confían mucho más en un correo con dominio propio que en uno personal gratuito, y además refuerzas tu marca en cada respuesta.',
      },
      {
        heading: 'Sincroniza tu correo empresarial en tu celular en 1 minuto',
        body: 'Entra a tu Portal de Clientes de Indeva → Email & Webmail para abrir Webmail, administrar buzones o descargar la configuración de 1 clic para iPhone/Mac.',
      },
      {
        heading: 'Agrega una firma limpia con el enlace a tu sitio web',
        body: 'Incluye tu nombre, teléfono y https://{{domain}} al final de cada correo para que cualquier contacto visite tu sitio con un toque.',
      },
    ],
    actionStepEn:
      'Log in to your Indeva Client Portal today to check your Email & Webmail settings or create a dedicated mailbox (like info@ or quotes@{{domain}}).',
    actionStepEs:
      'Inicia sesión hoy en tu Portal de Clientes de Indeva para revisar tu pestaña de Email & Webmail o crear un buzón dedicado (como info@ o ventas@{{domain}}).',
    ctaLabelEn: 'Manage Email in Client Portal',
    ctaLabelEs: 'Administrar Correo en el Portal',
    ctaTarget: 'portal',
  },
  {
    id: 'week-5-share-website-everywhere',
    weekNumber: 5,
    categoryEn: 'Traffic & Reach',
    categoryEs: 'Tráfico y Alcance',
    subjectEn: '5 free places to share {{domain}} for steady traffic',
    subjectEs: '5 lugares gratuitos donde compartir {{domain}} para atraer más visitas',
    headlineEn: 'Put Your Website Where Your Customers Already Look',
    headlineEs: 'Coloca Tu Sitio Web Donde Tus Clientes Ya Están Mirando',
    introEn:
      'Even the best website only performs when people see it. Linking {{domain}} across your everyday touchpoints creates steady, free referral traffic every single week.',
    introEs:
      'Incluso el mejor sitio web rinde mucho más cuando lo muestras de forma constante. Compartir {{domain}} en tus puntos de contacto diarios genera tráfico gratuito y constante cada semana.',
    tipsEn: [
      {
        heading: 'Social media bios & WhatsApp Business profile',
        body: 'Add https://{{domain}} to Instagram, Facebook, TikTok, LinkedIn, and your WhatsApp Business catalog so social followers convert easily.',
      },
      {
        heading: 'Quotes, receipts & email confirmations',
        body: 'Happy customers often forward your invoices or refer friends—having your website clearly printed makes referrals effortless.',
      },
      {
        heading: 'QR codes on cards, flyers & vehicles',
        body: 'A simple QR code pointing to https://{{domain}} lets people save your services in seconds without typing a URL.',
      },
    ],
    tipsEs: [
      {
        heading: 'Biografías de redes sociales y perfil de WhatsApp Business',
        body: 'Agrega https://{{domain}} en Instagram, Facebook, TikTok, LinkedIn y en tu perfil de WhatsApp Business para convertir seguidores en clientes.',
      },
      {
        heading: 'Cotizaciones, recibos y confirmaciones',
        body: 'Tus clientes satisfechos suelen recomendarte; tener tu sitio web visible facilita que compartan tu negocio con amigos y familiares.',
      },
      {
        heading: 'Códigos QR en tarjetas, volantes y vehículos',
        body: 'Un código QR directo a https://{{domain}} permite que cualquier persona vea tus servicios en segundos sin escribir la dirección.',
      },
    ],
    actionStepEn:
      'Pick 2 social profiles or business touchpoints today and verify your https://{{domain}} link is active and clickable.',
    actionStepEs:
      'Elige hoy 2 perfiles sociales o materiales de tu negocio y verifica que tu enlace https://{{domain}} esté visible y funcionando.',
    ctaLabelEn: 'Visit Your Live Website',
    ctaLabelEs: 'Visitar Tu Sitio Web',
    ctaTarget: 'website',
  },
  {
    id: 'week-6-speed-to-lead',
    weekNumber: 6,
    categoryEn: 'Sales Follow-Up',
    categoryEs: 'Seguimiento Comercial',
    subjectEn: 'How a 15-minute reply rule wins more website inquiries',
    subjectEs: 'Cómo responder en 15 minutos te hace ganar más clientes desde tu web',
    headlineEn: 'Speed-to-Lead: Turn Website Inquiries Into Booked Jobs',
    headlineEs: 'Velocidad de Respuesta: Convierte Consultas Web en Ventas Cerradas',
    introEn:
      'When someone submits a form or calls from {{domain}}, they are actively shopping right now. Businesses that respond within 15 minutes win a dramatically higher share of deals.',
    introEs:
      'Cuando alguien llena un formulario o llama desde {{domain}}, está buscando contratar en ese preciso momento. Los negocios que responden en menos de 15 minutos cierran una proporción mucho mayor de ventas.',
    tipsEn: [
      {
        heading: 'Test your contact form right now',
        body: 'Submit a quick test inquiry on {{domain}} to confirm notifications arrive instantly in the inbox you check most—and never land in spam.',
      },
      {
        heading: 'Keep a 3-line quick reply saved on your phone',
        body: 'Even if you are busy with a client, a fast message ("Thanks for reaching out—I saw your request and can call you at 3 PM") keeps the lead warm.',
      },
      {
        heading: 'Follow up once more 48 hours later',
        body: 'People get distracted. A polite second check-in recovers 20–30% of quotes that would otherwise go cold.',
      },
    ],
    tipsEs: [
      {
        heading: 'Haz una prueba de tu formulario de contacto hoy',
        body: 'Envía un mensaje de prueba desde {{domain}} para confirmar que las notificaciones llegan de inmediato a tu bandeja principal y no a spam.',
      },
      {
        heading: 'Guarda una respuesta rápida de 3 líneas en tu celular',
        body: 'Aunque estés ocupado con un cliente, responder rápido ("Gracias por escribirnos, recibimos tu mensaje y te llamo a las 3 PM") mantiene vivo el interés.',
      },
      {
        heading: 'Haz un segundo seguimiento 48 horas después',
        body: 'Los clientes se distraen con facilidad. Un recordatorio amable recupera entre un 20% y 30% de cotizaciones que de otro modo se perderían.',
      },
    ],
    actionStepEn:
      'Want your website form routed to a different email address or connected directly to WhatsApp/SMS? Send us a note through your Indeva Client Portal.',
    actionStepEs:
      '¿Deseas que los mensajes de tu formulario lleguen a otro correo o agregar botón directo de WhatsApp? Envíanos una solicitud desde tu Portal de Clientes de Indeva.',
    ctaLabelEn: 'Update Form or Contact Routing',
    ctaLabelEs: 'Actualizar Formulario o Contacto',
    ctaTarget: 'portal',
  },
  {
    id: 'week-7-keep-content-fresh',
    weekNumber: 7,
    categoryEn: 'Website Maintenance',
    categoryEs: 'Mantenimiento Web',
    subjectEn: 'A 5-minute website refresh that prevents lost sales',
    subjectEs: 'Una revisión de 5 minutos en tu sitio web para evitar ventas perdidas',
    headlineEn: 'Keep {{domain}} Fresh With Current Services & Seasonal Offers',
    headlineEs: 'Mantén {{domain}} Actualizado con Servicios y Ofertas de Temporada',
    introEn:
      'Old pricing, outdated hours, or missing new services quietly make visitors wonder if a business is still active. A quick quarterly tune-up keeps {{domain}} sharp and persuasive.',
    introEs:
      'Precios antiguos, horarios desactualizados o servicios nuevos que aún no aparecen pueden hacer dudar a un visitante. Una revisión rápida cada trimestre mantiene {{domain}} vigente y convincente.',
    tipsEn: [
      {
        heading: 'Add your newest or highest-margin service',
        body: 'If customers frequently ask whether you offer a specific service, give it a clear spot on your website so visitors do not have to guess.',
      },
      {
        heading: 'Highlight a seasonal promotion or bundle',
        body: 'A timely banner or special offer gives returning visitors a concrete reason to reach out this month instead of waiting.',
      },
      {
        heading: 'Review your FAQ & contact details',
        body: 'Answering the top 3 questions prospects ask on the phone saves you time and qualifies better leads automatically.',
      },
    ],
    tipsEs: [
      {
        heading: 'Agrega tu servicio más nuevo o más rentable',
        body: 'Si los clientes preguntan con frecuencia por un servicio específico, dale un lugar visible en tu sitio para que no tengan que adivinar.',
      },
      {
        heading: 'Destaca una promoción o paquete de temporada',
        body: 'Un anuncio o oferta temporal le da al visitante una razón concreta para contactarte este mes en lugar de posponerlo.',
      },
      {
        heading: 'Revisa tus preguntas frecuentes y datos de contacto',
        body: 'Responder las 3 dudas más comunes directamente en tu sitio te ahorra tiempo y atrae clientes mejor calificados.',
      },
    ],
    actionStepEn:
      'Need to update prices, services, hours, or add a seasonal banner on {{domain}}? Submit the details in your Client Portal and our team will handle the rest.',
    actionStepEs:
      '¿Necesitas actualizar precios, servicios, horarios o agregar una oferta en {{domain}}? Envíanos los detalles desde tu Portal de Clientes y nuestro equipo se encarga.',
    ctaLabelEn: 'Request Content Updates',
    ctaLabelEs: 'Solicitar Cambios de Contenido',
    ctaTarget: 'portal',
  },
  {
    id: 'week-8-measure-and-grow',
    weekNumber: 8,
    categoryEn: 'Growth Strategy',
    categoryEs: 'Estrategia de Crecimiento',
    subjectEn: 'One simple habit to make your website perform better every month',
    subjectEs: 'Un hábito sencillo para que tu sitio web rinda mejor cada mes',
    headlineEn: 'Measure What Brings Real Clients—Then Double Down',
    headlineEs: 'Mide Qué Atrae Clientes Reales y Multiplica Lo Que Funciona',
    introEn:
      'You do not need complicated spreadsheets to grow online. Tracking a few simple signals shows you exactly which part of {{domain}} deserves your focus next.',
    introEs:
      'No necesitas reportes complicados para crecer en línea. Observar unas cuantas señales simples te muestra exactamente qué parte de {{domain}} vale la pena potenciar.',
    tipsEn: [
      {
        heading: 'Ask every new lead: "How did you find us?"',
        body: 'Track whether clients came from Google, your website, Instagram, or referrals so you know which channel is paying off most.',
      },
      {
        heading: 'Turn your most common customer question into a website section',
        body: 'When prospects ask the same question repeatedly, adding a clear answer on {{domain}} builds confidence and helps Google rank your page.',
      },
      {
        heading: 'Book a quick growth check-in whenever your goals evolve',
        body: 'Whether you want to add new landing pages, bilingual support, or online booking, Indeva is here to help {{domain}} scale with your business.',
      },
    ],
    tipsEs: [
      {
        heading: 'Pregunta a cada cliente nuevo: "¿Cómo nos encontró?"',
        body: 'Anota si llegó por Google, tu sitio web, redes sociales o recomendación para saber qué canal te genera mejores resultados.',
      },
      {
        heading: 'Convierte la duda más repetida en una sección de tu sitio',
        body: 'Cuando varios clientes hacen la misma pregunta, responderla claramente en {{domain}} genera confianza y mejora tu posicionamiento en Google.',
      },
      {
        heading: 'Apóyate en nuestro equipo cuando tu negocio crezca',
        body: 'Ya sea agregar nuevas páginas de servicio, versión bilingüe o citas en línea, en Indeva estamos listos para ayudar a que {{domain}} crezca contigo.',
      },
    ],
    actionStepEn:
      'Reply directly to this email or open your Indeva Client Portal if you want a free 10-minute review of growth ideas tailored to {{domain}}.',
    actionStepEs:
      'Responde directamente a este correo o entra a tu Portal de Clientes de Indeva si deseas una revisión rápida y gratuita de ideas de crecimiento para {{domain}}.',
    ctaLabelEn: 'Explore Growth Ideas With Indeva',
    ctaLabelEs: 'Solicitar Revisión de Crecimiento',
    ctaTarget: 'portal',
  },
];

export function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function interpolateTemplate(
  text: string,
  vars: { firstName: string; customerName: string; domain: string }
): string {
  return String(text ?? '')
    .replace(/\{\{\s*firstName\s*\}\}/gi, vars.firstName)
    .replace(/\{\{\s*customerName\s*\}\}/gi, vars.customerName)
    .replace(/\{\{\s*domain\s*\}\}/gi, vars.domain);
}

export function getFirstName(customerName?: string): string {
  const cleaned = (customerName || '').trim();
  if (!cleaned) return 'there';
  return cleaned.split(/\s+/)[0] || cleaned;
}

export function buildBilingualSubject(
  episode: WeeklyTipEpisode,
  vars: { firstName: string; customerName: string; domain: string }
): string {
  const en = interpolateTemplate(episode.subjectEn, vars).trim();
  const es = interpolateTemplate(episode.subjectEs, vars).trim();
  if (en && es) return `${en} | ${es}`;
  return en || es || `Weekly Website Tip #${episode.weekNumber}`;
}

export interface RenderWeeklyTipEmailParams {
  episode: WeeklyTipEpisode;
  customerName: string;
  domain: string;
  portalUrl: string;
  unsubscribeUrl: string;
}

export function buildWeeklyTipEmailHtml({
  episode,
  customerName,
  domain,
  portalUrl,
  unsubscribeUrl,
}: RenderWeeklyTipEmailParams): string {
  const cleanDomain = (domain || 'yourwebsite.com').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const firstName = getFirstName(customerName);
  const vars = {
    firstName,
    customerName: customerName || 'Valued Client',
    domain: cleanDomain,
  };

  const headlineEn = escapeHtml(interpolateTemplate(episode.headlineEn, vars));
  const headlineEs = escapeHtml(interpolateTemplate(episode.headlineEs, vars));
  const introEn = escapeHtml(interpolateTemplate(episode.introEn, vars));
  const introEs = escapeHtml(interpolateTemplate(episode.introEs, vars));
  const actionStepEn = escapeHtml(interpolateTemplate(episode.actionStepEn, vars));
  const actionStepEs = escapeHtml(interpolateTemplate(episode.actionStepEs, vars));
  const categoryEn = escapeHtml(episode.categoryEn || 'Website Growth');
  const categoryEs = escapeHtml(episode.categoryEs || 'Crecimiento Web');
  const ctaLabelEn = escapeHtml(episode.ctaLabelEn || 'Open Client Portal');
  const ctaLabelEs = escapeHtml(episode.ctaLabelEs || 'Abrir Portal de Clientes');
  const safeFirstName = escapeHtml(firstName);
  const safeDomain = escapeHtml(cleanDomain);
  const websiteUrl = `https://${cleanDomain}`;
  const primaryCtaUrl = episode.ctaTarget === 'website' ? websiteUrl : portalUrl;

  const renderTips = (tips: WeeklyTipPoint[]) =>
    tips
      .map(
        (tip, idx) => `
          <tr>
            <td style="padding: 0 0 14px 0;">
              <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px;">
                <tr>
                  <td style="padding: 14px 16px;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="30" valign="top" style="padding-top: 2px;">
                          <div style="width: 22px; height: 22px; border-radius: 999px; background-color: #ff8f26; color: #ffffff; font-size: 12px; font-weight: 800; line-height: 22px; text-align: center;">
                            ${idx + 1}
                          </div>
                        </td>
                        <td valign="top" style="padding-left: 8px;">
                          <p style="margin: 0 0 4px 0; font-size: 14px; font-weight: 700; color: #0f172a; line-height: 20px;">
                            ${escapeHtml(interpolateTemplate(tip.heading, vars))}
                          </p>
                          <p style="margin: 0; font-size: 13px; color: #475569; line-height: 20px;">
                            ${escapeHtml(interpolateTemplate(tip.body, vars))}
                          </p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        `
      )
      .join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${escapeHtml(buildBilingualSubject(episode, vars))}</title>
    </head>
    <body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background-color: #f4f6f8; padding: 36px 14px;">
        <tr>
          <td align="center">
            <table width="600" cellpadding="0" cellspacing="0" style="max-width: 600px; width: 100%; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0,0,0,0.05); border: 1px solid #e5e7eb;">

              <!-- Brand Header -->
              <tr>
                <td style="padding: 34px 36px 28px 36px; background: linear-gradient(135deg, #ff8f26 0%, #f97316 100%); text-align: center;">
                  <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 700; color: #ffedd5; text-transform: uppercase; letter-spacing: 1.4px;">
                    Monday Website Growth Series · Week ${episode.weekNumber}
                  </p>
                  <h1 style="margin: 0; color: #ffffff; font-size: 25px; font-weight: 800; letter-spacing: -0.4px;">
                    Indeva Websites
                  </h1>
                  <p style="margin: 8px 0 0 0; font-size: 12px; color: #fff7ed;">
                    English below &nbsp;·&nbsp; <a href="#espanol" style="color: #ffffff; font-weight: 700; text-decoration: underline;">Leer en Español ↓</a>
                  </p>
                </td>
              </tr>

              <!-- ENGLISH SECTION -->
              <tr>
                <td style="padding: 34px 36px 28px 36px;">
                  <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 700; color: #ff8f26; text-transform: uppercase; letter-spacing: 1px;">
                    English · ${categoryEn}
                  </p>
                  <h2 style="margin: 0 0 14px 0; font-size: 21px; line-height: 28px; font-weight: 800; color: #0f172a; letter-spacing: -0.3px;">
                    ${headlineEn}
                  </h2>
                  <p style="margin: 0 0 14px 0; font-size: 15px; color: #1e293b; font-weight: 600;">
                    Hi ${safeFirstName},
                  </p>
                  <p style="margin: 0 0 22px 0; font-size: 14px; line-height: 22px; color: #475569;">
                    ${introEn}
                  </p>

                  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 10px;">
                    ${renderTips(episode.tipsEn)}
                  </table>

                  <div style="background-color: #fff7ed; border-left: 4px solid #ff8f26; border-radius: 6px; padding: 14px 16px; margin-top: 8px;">
                    <p style="margin: 0 0 4px 0; font-size: 11px; font-weight: 800; color: #c2410c; text-transform: uppercase; letter-spacing: 0.6px;">
                      This Week's 5-Minute Action
                    </p>
                    <p style="margin: 0; font-size: 13px; line-height: 20px; color: #7c2d12;">
                      ${actionStepEn}
                    </p>
                  </div>
                </td>
              </tr>

              <!-- BILINGUAL DIVIDER -->
              <tr>
                <td id="espanol" style="padding: 0 36px;">
                  <table width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                      <td style="border-top: 1px solid #e2e8f0; height: 1px; line-height: 1px;">&nbsp;</td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- SPANISH SECTION -->
              <tr>
                <td style="padding: 28px 36px 32px 36px;">
                  <p style="margin: 0 0 8px 0; font-size: 11px; font-weight: 700; color: #ff8f26; text-transform: uppercase; letter-spacing: 1px;">
                    Español · ${categoryEs}
                  </p>
                  <h2 style="margin: 0 0 14px 0; font-size: 21px; line-height: 28px; font-weight: 800; color: #0f172a; letter-spacing: -0.3px;">
                    ${headlineEs}
                  </h2>
                  <p style="margin: 0 0 14px 0; font-size: 15px; color: #1e293b; font-weight: 600;">
                    Hola ${safeFirstName},
                  </p>
                  <p style="margin: 0 0 22px 0; font-size: 14px; line-height: 22px; color: #475569;">
                    ${introEs}
                  </p>

                  <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 10px;">
                    ${renderTips(episode.tipsEs)}
                  </table>

                  <div style="background-color: #fff7ed; border-left: 4px solid #ff8f26; border-radius: 6px; padding: 14px 16px; margin-top: 8px;">
                    <p style="margin: 0 0 4px 0; font-size: 11px; font-weight: 800; color: #c2410c; text-transform: uppercase; letter-spacing: 0.6px;">
                      Acción Rápida de 5 Minutos Esta Semana
                    </p>
                    <p style="margin: 0; font-size: 13px; line-height: 20px; color: #7c2d12;">
                      ${actionStepEs}
                    </p>
                  </div>
                </td>
              </tr>

              <!-- UNIFIED DARK CTA CARD -->
              <tr>
                <td style="padding: 0 36px 32px 36px;">
                  <div style="background-color: #0B1220; border-radius: 14px; padding: 24px 26px; text-align: center;">
                    <p style="margin: 0 0 6px 0; font-size: 11px; font-weight: 700; color: #ff8f26; text-transform: uppercase; letter-spacing: 1px;">
                      ${safeDomain} · Indeva Client Portal
                    </p>
                    <p style="margin: 0 0 18px 0; font-size: 13px; line-height: 20px; color: #cbd5e1;">
                      Want our team to apply these updates for you? / ¿Quieres que nuestro equipo aplique estas mejoras por ti?
                    </p>
                    <a href="${escapeHtml(primaryCtaUrl)}" target="_blank" style="display: inline-block; background-color: #ff8f26; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 700; padding: 12px 26px; border-radius: 10px; margin: 0 4px 8px 4px;">
                      ${ctaLabelEn} / ${ctaLabelEs} →
                    </a>
                    <div style="margin-top: 10px;">
                      <a href="${escapeHtml(websiteUrl)}" target="_blank" style="color: #94a3b8; font-size: 12px; text-decoration: underline;">
                        Visit ${safeDomain}
                      </a>
                      <span style="color: #475569; font-size: 12px;"> &nbsp;·&nbsp; </span>
                      <a href="${escapeHtml(portalUrl)}" target="_blank" style="color: #94a3b8; font-size: 12px; text-decoration: underline;">
                        Client Portal
                      </a>
                    </div>
                  </div>
                </td>
              </tr>

              <!-- FOOTER -->
              <tr>
                <td style="padding: 22px 36px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;">
                  <p style="font-size: 12px; color: #64748b; margin: 0 0 8px 0;">
                    Need help? Reply to this email or contact <a href="mailto:web@indevasa.com" style="color: #ea580c; text-decoration: none; font-weight: 600;">web@indevasa.com</a>
                  </p>
                  <p style="font-size: 11px; color: #94a3b8; margin: 0 0 8px 0;">
                    You are receiving this weekly Monday tip as an active Indeva Websites client. Critical hosting &amp; renewal notices are managed separately.
                  </p>
                  <p style="font-size: 11px; color: #94a3b8; margin: 0;">
                    <a href="${escapeHtml(unsubscribeUrl)}" style="color: #64748b; text-decoration: underline;">Unsubscribe from weekly tips / Cancelar consejos semanales</a>
                    &nbsp;·&nbsp; © ${new Date().getFullYear()} Indeva Websites
                  </p>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
}
