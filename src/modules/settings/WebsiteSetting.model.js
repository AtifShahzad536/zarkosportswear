import mongoose from 'mongoose';

const WebsiteSettingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'global', unique: true },
    company: {
      brandName: { type: String, default: 'ZARKO' },
      legalName: { type: String, default: 'Zarko Sportswear Manufacturing' },
      tagline: { type: String, default: 'Custom Team Uniforms & Athletic Apparel Manufacturer' },
      factoryCity: { type: String, default: 'Sialkot, Punjab, Pakistan' },
      primaryMarket: { type: String, default: 'United States — DDP Door-to-Door' },
      yearsInOperation: { type: String, default: '10+ Years' },
    },
    branding: {
      logoUrl: { type: String, default: '/logo.png' },
      logoDarkUrl: { type: String, default: '/logo.png' },
      faviconUrl: { type: String, default: '/favicon.ico' },
      ogDefaultImage: { type: String, default: '' },
      primaryColor: { type: String, default: '#000000' },
      accentColor: { type: String, default: '#4822A5' },
    },
    announcementBar: {
      enabled: { type: Boolean, default: true },
      leftText: { type: String, default: 'MADE IN SIALKOT. NO MINIMUM ORDER (1+ PC) & FREE EXPRESS SHIPPING (DUTY PAID).' },
      rightPhoneLabel: { type: String, default: 'WHATSAPP +92 303 9200750' },
      rightPhoneHref: { type: String, default: 'https://wa.me/923039200750' },
      rightSpecLabel: { type: String, default: 'FACTORY SPEC' },
      rightSpecHref: { type: String, default: '/manufacturing' },
    },
    contactInfo: {
      email: { type: String, default: 'zarkosportswear@gmail.com' },
      whatsapp: { type: String, default: '+92 303 9200750' },
      whatsappUrl: { type: String, default: 'https://wa.me/923039200750' },
      phone: { type: String, default: '+92 303 9200750' },
      address: { type: String, default: 'Sialkot Export Industrial Zone, Sialkot 51310, Pakistan' },
      workingHours: { type: String, default: 'Mon–Sat · 9:00 AM – 9:00 PM PKT (US EST/CST Support)' },
    },
    manufacturingInfo: {
      moqDefault: { type: String, default: 'No Minimum (Order 1+ Piece; Reorders 0 Min)' },
      sampleLeadTime: { type: String, default: '10 Days (Credited in Full Against Bulk)' },
      productionLeadTime: { type: String, default: '15–25 Days After Mockup Approval' },
      mockupTurnaround: { type: String, default: '24–48 Hours (Free, Unlimited Revisions)' },
      shippingTerms: { type: String, default: 'Free Express Shipping (4–7 Days via DHL/FedEx/UPS • 50+ Countries • Duty Paid)' },
      incotermsNote: { type: String, default: 'All-inclusive USD pricing: fabric, cut & sew, names, numbers, logos, private labelling, packaging, freight & import duty.' },
    },
    footerConfig: {
      aboutText: {
        type: String,
        default: 'Factory-direct custom athletic uniforms for US high schools, colleges, clubs, and sportswear brands.',
      },
      copyrightText: { type: String, default: '© 2026 ZARKO Sportswear. All rights reserved.' },
      showNewsletter: { type: Boolean, default: false },
    },
    seoDefaults: {
      titleTemplate: { type: String, default: '%s | ZARKO Sportswear' },
      defaultTitle: { type: String, default: 'ZARKO Sportswear | Custom Team Uniform Manufacturer' },
      defaultDescription: {
        type: String,
        default: 'Factory-direct sublimated and tackle-twill team uniforms built in Sialkot with DDP air delivery to the USA.',
      },
      robotsTxt: {
        type: String,
        default: 'User-agent: *\nAllow: /\nDisallow: /admin/\nSitemap: https://zarkowear.com/sitemap.xml',
      },
      googleAnalyticsId: { type: String, default: '' },
      facebookPixelId: { type: String, default: '' },
    },
    systemFeatures: {
      aiAssistantEnabled: { type: Boolean, default: true },
      builder3dEnabled: { type: Boolean, default: true },
      clubRegistrationEnabled: { type: Boolean, default: true },
      maintenanceMode: { type: Boolean, default: false },
      maintenanceMessage: {
        type: String,
        default: 'Our storefront is undergoing scheduled factory catalog updates. Please check back shortly or message us on WhatsApp.',
      },
      adminIdleTimeoutMinutes: { type: Number, default: 120 },
    },
  },
  { timestamps: true, collection: 'website_settings' },
);

export const WebsiteSetting =
  mongoose.models.WebsiteSetting || mongoose.model('WebsiteSetting', WebsiteSettingSchema);
