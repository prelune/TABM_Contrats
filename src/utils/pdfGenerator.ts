import { BrandCharter } from '../types';

/**
 * Module d'impression et de génération PDF natif haute fidélité.
 * Ouvre le dialogue d'impression / enregistrement PDF du navigateur avec un rendu
 * 100% vectoriel, net et conforme à la charte graphique de l'entreprise.
 */
export function printContractDocument(
  elementId: string,
  documentTitle: string = 'Contrat de travail - TABM',
  charter?: BrandCharter
): void {
  const element = document.getElementById(elementId);
  if (!element) {
    window.print();
    return;
  }

  const isCharterActive = Boolean(charter?.enabled);
  const fontFamily = (isCharterActive && charter?.fontFamily) || 'Verdana, Geneva, sans-serif';
  const fontSizePt = (isCharterActive && charter?.fontSizePt) || 10;
  const lineHeight = (isCharterActive && charter?.lineHeight) || 1.28;
  const primaryColor = (isCharterActive && charter?.primaryColor) || '#0f172a';
  const textColor = (isCharterActive && charter?.textColor) || '#1e293b';

  const isFullPageBg = Boolean(
    isCharterActive && charter?.layoutMode === 'full_page_background' && charter?.fullPageBackgroundUrl
  );

  // Extraire les zones sémantiques si présentes
  const headerZoneEl = element.querySelector('.contract-header-zone');
  const mainContentEl = element.querySelector('.contract-main-content');
  const footerZoneEl = element.querySelector('.contract-footer-zone');

  const headerHtml = headerZoneEl ? headerZoneEl.innerHTML.trim() : '';
  const mainContentHtml = mainContentEl ? mainContentEl.innerHTML : element.innerHTML;
  const footerHtml = footerZoneEl ? footerZoneEl.innerHTML.trim() : '';

  const repeatHeader = Boolean(isCharterActive && charter?.headerRepeatOnAllPages && headerHtml);
  const repeatFooter = Boolean(isCharterActive && charter?.footerRepeatOnAllPages && footerHtml);

  // Construire le corps HTML imprimable selon le mode
  let printableBodyHtml = '';

  if (isFullPageBg && charter?.fullPageBackgroundUrl) {
    const topMm = charter.pageMarginTopMm ?? 38;
    const bottomMm = charter.pageMarginBottomMm ?? 26;
    const sideMm = charter.pageMarginSideMm ?? 15;

    printableBodyHtml = `
      <div class="print-full-bg">
        <img src="${charter.fullPageBackgroundUrl}" alt="" />
      </div>
      <table class="print-layout-table" style="width:100%;border-collapse:collapse;">
        <thead>
          <tr><td style="height:${topMm}mm;padding:0;border:none;"></td></tr>
        </thead>
        <tfoot>
          <tr><td style="height:${bottomMm}mm;padding:0;border:none;"></td></tr>
        </tfoot>
        <tbody>
          <tr>
            <td style="padding:0 ${sideMm}mm;border:none;vertical-align:top;">
              ${mainContentHtml}
            </td>
          </tr>
        </tbody>
      </table>
    `;
  } else if (mainContentEl) {
    // Mode en-tête / pied de page classique ou charte header_footer
    printableBodyHtml = `
      <table class="print-layout-table" style="width:100%;border-collapse:collapse;">
        ${
          repeatHeader
            ? `<thead><tr><td class="print-header-cell" style="padding:0 0 8px 0;border:none;">${headerHtml}</td></tr></thead>`
            : ''
        }
        ${
          repeatFooter
            ? `<tfoot><tr><td class="print-footer-cell" style="padding:10px 0 0 0;border:none;">${footerHtml}</td></tr></tfoot>`
            : ''
        }
        <tbody>
          <tr>
            <td style="padding:0;border:none;vertical-align:top;">
              ${!repeatHeader && headerHtml ? `<div class="contract-header-zone">${headerHtml}</div>` : ''}
              ${mainContentHtml}
              ${!repeatFooter && footerHtml ? `<div class="contract-footer-zone">${footerHtml}</div>` : ''}
            </td>
          </tr>
        </tbody>
      </table>
    `;
  } else {
    printableBodyHtml = element.innerHTML;
  }

  // Récupérer toutes les feuilles de style actives dans l'application
  const activeStyles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
    .map((node) => node.outerHTML)
    .join('\n');

  const pageMarginCss = isFullPageBg ? '0mm' : '14mm 15mm 14mm 15mm';

  try {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      window.print();
      return;
    }

    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html lang="fr">
        <head>
          <meta charset="utf-8">
          <title>${documentTitle}</title>
          ${activeStyles}
          <style>
            @page {
              size: A4 portrait;
              margin: ${pageMarginCss};
            }
            * {
              box-sizing: border-box !important;
              -webkit-print-color-adjust: exact !important;
              print-color-adjust: exact !important;
            }
            html, body {
              background-color: #ffffff !important;
              color: ${textColor} !important;
              margin: 0 !important;
              padding: 0 !important;
              width: 100% !important;
              font-family: ${fontFamily} !important;
              font-size: ${fontSizePt}pt !important;
              line-height: ${lineHeight} !important;
            }
            .print-full-bg {
              position: fixed !important;
              top: 0 !important;
              left: 0 !important;
              width: 210mm !important;
              height: 297mm !important;
              z-index: -1 !important;
              pointer-events: none !important;
              overflow: hidden !important;
            }
            .print-full-bg img {
              width: 210mm !important;
              height: 297mm !important;
              object-fit: fill !important;
              display: block !important;
            }
            .contract-print-page {
              width: 100% !important;
              max-width: 100% !important;
              margin: 0 auto !important;
              padding: 0 !important;
              background: transparent !important;
              box-shadow: none !important;
              border: none !important;
              font-family: ${fontFamily} !important;
              font-size: ${fontSizePt}pt !important;
              line-height: ${lineHeight} !important;
              position: relative !important;
              z-index: 1 !important;
            }
            .print-layout-table {
              width: 100% !important;
              border-collapse: collapse !important;
            }
            .print-layout-table thead {
              display: table-header-group !important;
            }
            .print-layout-table tfoot {
              display: table-footer-group !important;
            }
            h1, h2, h3, h4, p, div, span, em, strong {
              font-family: ${fontFamily} !important;
            }
            .contract-header-zone img,
            .print-header-cell img {
              max-width: 100% !important;
              height: auto !important;
            }
            .contract-footer-zone img,
            .print-footer-cell img {
              max-width: 100% !important;
              height: auto !important;
            }
            /* Respect strict de la disposition des blocs sans coupure orpheline */
            .parties-block {
              page-break-after: avoid !important;
              break-after: avoid !important;
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              margin-top: 0.65rem !important;
              margin-bottom: 0.75rem !important;
              padding: 0.65rem 0.85rem !important;
            }
            .articles-container {
              margin-top: 0.75rem !important;
              margin-bottom: 1.5rem !important;
            }
            .article-block {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              margin-top: 0 !important;
              margin-bottom: 2.25rem !important;
              padding-bottom: 0.25rem !important;
              font-family: ${fontFamily} !important;
              font-size: ${fontSizePt}pt !important;
              line-height: ${lineHeight} !important;
            }
            .article-block:first-of-type {
              page-break-before: avoid !important;
              break-before: avoid !important;
              margin-top: 0.5rem !important;
            }
            .article-block h3 {
              page-break-after: avoid !important;
              break-after: avoid !important;
              font-size: ${fontSizePt}pt !important;
              font-weight: bold !important;
              text-transform: uppercase !important;
              color: ${primaryColor} !important;
              border-bottom: 1px solid #e2e8f0 !important;
              padding-bottom: 0.25rem !important;
              margin-bottom: 0.5rem !important;
              line-height: 1.25 !important;
            }
            .article-block div {
              font-family: ${fontFamily} !important;
              font-size: ${fontSizePt}pt !important;
              line-height: ${lineHeight} !important;
              color: ${textColor} !important;
              white-space: pre-wrap !important;
              word-break: break-word !important;
            }
            .signatures-block {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              margin-top: 2rem !important;
              padding-top: 1.25rem !important;
              border-top: 2px solid ${primaryColor} !important;
            }
            .signature-grid {
              display: flex !important;
              flex-direction: row !important;
              gap: 1.5rem !important;
              justify-content: space-between !important;
              padding-top: 0.25rem !important;
              padding-bottom: 0.5rem !important;
            }
            .signature-box {
              flex: 1 1 0% !important;
              border: 2px solid #94a3b8 !important;
              background-color: #f8fafc !important;
              border-radius: 0.5rem !important;
              padding: 1rem !important;
              min-height: 9.5rem !important;
              height: auto !important;
              display: flex !important;
              flex-direction: column !important;
              justify-content: space-between !important;
              box-sizing: border-box !important;
            }
            .contract-footer-note {
              page-break-inside: avoid !important;
              break-inside: avoid !important;
              margin-top: 1.5rem !important;
              padding-top: 0.75rem !important;
              border-top: 1px solid #cbd5e1 !important;
              font-family: ${fontFamily} !important;
              font-size: 7.5pt !important;
              color: #64748b !important;
              line-height: 1.25 !important;
              text-align: left !important;
              white-space: pre-line !important;
              display: block !important;
              position: static !important;
            }
            .no-print {
              display: none !important;
            }
          </style>
        </head>
        <body>
          <div class="contract-print-page">
            ${printableBodyHtml}
          </div>
        </body>
      </html>
    `);
    doc.close();

    // Attendre le chargement des images injectées puis imprimer
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch (err) {
        console.warn('Impression via iframe non disponible, basculement vers window.print :', err);
        window.print();
      } finally {
        setTimeout(() => {
          if (document.body.contains(iframe)) {
            document.body.removeChild(iframe);
          }
        }, 2500);
      }
    }, 450);
  } catch (err) {
    console.warn("Erreur lors de la préparation d'impression :", err);
    window.print();
  }
}
