import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import JSZip from 'jszip';
import { BrandCharter } from '../types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface ParsedLetterheadResult {
  charter: BrandCharter;
  detectedFontLabel?: string;
  footerTextFallback?: string;
  hasComplexShapes?: boolean;
  warnings: string[];
}

const FONT_FALLBACKS: Record<string, string> = {
  verdana: 'Verdana, Geneva, sans-serif',
  arial: 'Arial, Helvetica, sans-serif',
  calibri: 'Calibri, "Segoe UI", Arial, sans-serif',
  segoe: '"Segoe UI", Arial, sans-serif',
  georgia: 'Georgia, Cambria, "Times New Roman", serif',
  times: '"Times New Roman", Times, Georgia, serif',
  cambria: 'Cambria, Georgia, serif',
  roboto: 'Roboto, Arial, sans-serif',
  montserrat: 'Montserrat, Arial, sans-serif',
  tahoma: 'Tahoma, Geneva, sans-serif',
  trebuchet: '"Trebuchet MS", Helvetica, sans-serif',
  helvetica: 'Helvetica, Arial, sans-serif',
};

function mapFontNameToCss(rawName?: string): { css: string; label: string } | null {
  if (!rawName) return null;
  const clean = rawName.toLowerCase();
  for (const [key, css] of Object.entries(FONT_FALLBACKS)) {
    if (clean.includes(key)) {
      const label = key.charAt(0).toUpperCase() + key.slice(1);
      return { css, label };
    }
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Analyse les pixels d'un canvas A4 pour détecter automatiquement les zones d'en-tête,
 * de pied de page et la couleur dominante de la charte.
 */
function analyzePdfCanvas(canvas: HTMLCanvasElement): {
  headerCropPercent: number;
  footerCropPercent: number;
  dominantColor: string;
} {
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { headerCropPercent: 16, footerCropPercent: 12, dominantColor: '#0f172a' };
  }

  const w = canvas.width;
  const h = canvas.height;
  const imgData = ctx.getImageData(0, 0, w, h).data;

  // Vérifier pour chaque ligne y si elle contient du contenu non blanc
  const rowHasInk = new Uint8Array(h);
  const colorBuckets = new Map<string, { count: number; r: number; g: number; b: number }>();

  for (let y = 0; y < h; y += 2) {
    let nonWhiteCount = 0;
    for (let x = 0; x < w; x += 4) {
      const idx = (y * w + x) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const a = imgData[idx + 3];

      if (a > 20 && (r < 244 || g < 244 || b < 244)) {
        nonWhiteCount++;

        // Collecter les couleurs marquées dans les 30% supérieurs ou 20% inférieurs
        if (y < h * 0.3 || y > h * 0.8) {
          const maxC = Math.max(r, g, b);
          const minC = Math.min(r, g, b);
          const saturation = maxC === 0 ? 0 : (maxC - minC) / maxC;
          if (saturation > 0.22 && maxC > 45 && minC < 210) {
            // Regrouper par pas de 16 pour trouver la couleur dominante
            const key = `${r >> 4}-${g >> 4}-${b >> 4}`;
            const prev = colorBuckets.get(key);
            if (prev) {
              prev.count++;
            } else {
              colorBuckets.set(key, { count: 1, r, g, b });
            }
          }
        }
      }
    }
    if (nonWhiteCount >= 2) {
      rowHasInk[y] = 1;
      if (y + 1 < h) rowHasInk[y + 1] = 1;
    }
  }

  // Trouver la fin de l'en-tête (chercher le premier grand espace blanc >= 3% après du contenu dans le haut)
  const topLimit = Math.floor(h * 0.36);
  const gapThreshold = Math.max(18, Math.floor(h * 0.025));
  let lastHeaderInkY = Math.floor(h * 0.14);
  let seenTopContent = false;
  let consecutiveWhite = 0;

  for (let y = 0; y < topLimit; y++) {
    if (rowHasInk[y]) {
      seenTopContent = true;
      lastHeaderInkY = y;
      consecutiveWhite = 0;
    } else if (seenTopContent) {
      consecutiveWhite++;
      if (consecutiveWhite >= gapThreshold && lastHeaderInkY > h * 0.04) {
        break;
      }
    }
  }

  // Trouver le début du pied de page (chercher depuis le bas jusqu'à 30% de hauteur)
  const bottomLimit = Math.floor(h * 0.72);
  let firstFooterInkY = Math.floor(h * 0.89);
  let seenBottomContent = false;
  consecutiveWhite = 0;

  for (let y = h - 1; y >= bottomLimit; y--) {
    if (rowHasInk[y]) {
      seenBottomContent = true;
      firstFooterInkY = y;
      consecutiveWhite = 0;
    } else if (seenBottomContent) {
      consecutiveWhite++;
      if (consecutiveWhite >= gapThreshold && firstFooterInkY < h * 0.96) {
        break;
      }
    }
  }

  let headerCropPercent = Math.round(((lastHeaderInkY + h * 0.015) / h) * 100);
  headerCropPercent = Math.max(8, Math.min(35, headerCropPercent));

  let footerCropPercent = Math.round(((h - (firstFooterInkY - h * 0.015)) / h) * 100);
  footerCropPercent = Math.max(6, Math.min(28, footerCropPercent));

  let dominantColor = '#0f172a';
  let bestCount = 0;
  for (const bucket of colorBuckets.values()) {
    if (bucket.count > bestCount) {
      bestCount = bucket.count;
      dominantColor = rgbToHex(bucket.r, bucket.g, bucket.b);
    }
  }

  return { headerCropPercent, footerCropPercent, dominantColor };
}

/**
 * Rogne une image A4 (en dataURL) selon les pourcentages haut / bas souhaités.
 */
export async function cropLetterheadZonesFromFullPage(
  fullPageDataUrl: string,
  headerPercent: number,
  footerPercent: number
): Promise<{ headerImageUrl: string; footerImageUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.width;
      const h = img.height;

      const headerH = Math.max(20, Math.round((h * Math.max(4, Math.min(40, headerPercent))) / 100));
      const footerH = Math.max(20, Math.round((h * Math.max(4, Math.min(35, footerPercent))) / 100));

      // Header canvas
      const headerCanvas = document.createElement('canvas');
      headerCanvas.width = w;
      headerCanvas.height = headerH;
      const hCtx = headerCanvas.getContext('2d');
      if (hCtx) {
        hCtx.fillStyle = '#ffffff';
        hCtx.fillRect(0, 0, w, headerH);
        hCtx.drawImage(img, 0, 0, w, headerH, 0, 0, w, headerH);
      }

      // Footer canvas
      const footerCanvas = document.createElement('canvas');
      footerCanvas.width = w;
      footerCanvas.height = footerH;
      const fCtx = footerCanvas.getContext('2d');
      if (fCtx) {
        fCtx.fillStyle = '#ffffff';
        fCtx.fillRect(0, 0, w, footerH);
        fCtx.drawImage(img, 0, h - footerH, w, footerH, 0, 0, w, footerH);
      }

      resolve({
        headerImageUrl: headerCanvas.toDataURL('image/png'),
        footerImageUrl: footerCanvas.toDataURL('image/png'),
      });
    };
    img.onerror = () => reject(new Error("Impossible de recadrer l'image de la charte."));
    img.src = fullPageDataUrl;
  });
}

/**
 * Importe et analyse un document PDF (papier à en-tête / charte graphique).
 */
export async function parsePdfLetterhead(file: File): Promise<ParsedLetterheadResult> {
  const warnings: string[] = [];
  const arrayBuffer = await file.arrayBuffer();

  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  if (pdf.numPages > 1) {
    warnings.push(
      `Le PDF contient ${pdf.numPages} pages : seule la page 1 a été analysée comme modèle d'en-tête et pied de page.`
    );
  }

  const page = await pdf.getPage(1);
  const baseViewport = page.getViewport({ scale: 1 });
  // Rendu haute définition (~1240px de large pour un A4 net à l'écran et à l'impression)
  const targetWidth = 1240;
  const scale = targetWidth / baseViewport.width;
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Contexte graphique Canvas indisponible.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvasContext: ctx, viewport, canvas }).promise;

  // Détection automatique des polices dans le texte PDF s'il y en a
  let detectedCssFont = 'Verdana, Geneva, sans-serif';
  let detectedFontLabel = 'Verdana';
  try {
    const textContent = await page.getTextContent();
    const styles = textContent.styles || {};
    for (const styleObj of Object.values(styles)) {
      const mapped = mapFontNameToCss(styleObj.fontFamily);
      if (mapped) {
        detectedCssFont = mapped.css;
        detectedFontLabel = mapped.label;
        break;
      }
    }
  } catch {
    // Pas critique si le PDF est entièrement vectorisé en courbes
  }

  const { headerCropPercent, footerCropPercent, dominantColor } = analyzePdfCanvas(canvas);
  // JPEG haute qualité pour le fond complet afin de garder un poids raisonnable tout en restant net
  const fullPageBackgroundUrl = canvas.toDataURL('image/jpeg', 0.92);

  const { headerImageUrl, footerImageUrl } = await cropLetterheadZonesFromFullPage(
    fullPageBackgroundUrl,
    headerCropPercent,
    footerCropPercent
  );

  // Calcul des marges approximatives en mm pour le mode Fond de page A4 (A4 = 297mm de haut)
  const pageMarginTopMm = Math.max(18, Math.round((297 * headerCropPercent) / 100) + 4);
  const pageMarginBottomMm = Math.max(15, Math.round((297 * footerCropPercent) / 100) + 4);

  return {
    charter: {
      enabled: true,
      sourceType: 'pdf',
      sourceFileName: file.name,
      importedAt: new Date().toISOString(),
      layoutMode: 'header_footer',
      headerImageUrl,
      headerCropPercent,
      headerRepeatOnAllPages: true,
      footerImageUrl,
      footerCropPercent,
      footerRepeatOnAllPages: true,
      fullPageBackgroundUrl,
      pageMarginTopMm,
      pageMarginBottomMm,
      pageMarginSideMm: 15,
      fontFamily: detectedCssFont,
      fontSizePt: 10,
      lineHeight: 1.28,
      primaryColor: dominantColor,
      accentColor: dominantColor !== '#0f172a' ? dominantColor : '#2563eb',
      textColor: '#1e293b',
      showContractSubtitle: true,
    },
    detectedFontLabel,
    warnings,
  };
}

/**
 * Convertit un fichier image (PNG/JPG/WebP) en DataURL redimensionné proprement.
 */
export async function parseImageAsset(file: File, maxWidth = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (evt) => {
      const rawUrl = evt.target?.result as string;
      if (!rawUrl) {
        reject(new Error("Impossible de lire l'image."));
        return;
      }
      const img = new Image();
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/png'));
        } else {
          resolve(rawUrl);
        }
      };
      img.onerror = () => reject(new Error('Format image invalide.'));
      img.src = rawUrl;
    };
    reader.onerror = () => reject(new Error('Erreur de lecture du fichier.'));
    reader.readAsDataURL(file);
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getElementsByLocalName(root: Document | Element, localName: string): Element[] {
  const all = root.getElementsByTagName('*');
  const matches: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    if (all[i].localName === localName) {
      matches.push(all[i]);
    }
  }
  return matches;
}

function getFirstDirectOrDescendant(root: Element, localName: string): Element | null {
  const matches = getElementsByLocalName(root, localName);
  return matches.length > 0 ? matches[0] : null;
}

function getDirectChildrenByLocalName(parent: Element, localName: string): Element[] {
  const res: Element[] = [];
  for (let i = 0; i < parent.children.length; i++) {
    if (parent.children[i].localName === localName) {
      res.push(parent.children[i]);
    }
  }
  return res;
}

function getAttr(el: Element | null, attrLocalName: string): string | null {
  if (!el) return null;
  for (let i = 0; i < el.attributes.length; i++) {
    const attr = el.attributes[i];
    if (attr.localName === attrLocalName || attr.name === attrLocalName) {
      return attr.value;
    }
  }
  return null;
}

function normalizeWordColor(val: string | null): string | null {
  if (!val) return null;
  const clean = val.trim().replace('#', '');
  if (/^[0-9a-fA-F]{6}$/.test(clean) && clean.toLowerCase() !== 'auto') {
    return `#${clean}`;
  }
  return null;
}

function parseRelsXml(relsText: string): Record<string, string> {
  const map: Record<string, string> = {};
  const parser = new DOMParser();
  const doc = parser.parseFromString(relsText, 'application/xml');
  const rels = getElementsByLocalName(doc, 'Relationship');
  rels.forEach((rel) => {
    const id = rel.getAttribute('Id');
    const target = rel.getAttribute('Target');
    if (id && target) {
      map[id] = target;
    }
  });
  return map;
}

async function convertZipImageToDataUrl(zip: JSZip, targetPath: string): Promise<string | null> {
  // Normaliser le chemin dans word/
  const cleanTarget = targetPath.replace(/^\.\.\//, '').replace(/^\//, '');
  const fullPath = cleanTarget.startsWith('word/') ? cleanTarget : `word/${cleanTarget}`;
  const entry = zip.file(fullPath);
  if (!entry) return null;

  const ext = fullPath.split('.').pop()?.toLowerCase() || '';
  if (!['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg'].includes(ext)) {
    return null; // EMF / WMF non supportés nativement par les navigateurs
  }

  const mime =
    ext === 'svg'
      ? 'image/svg+xml'
      : ext === 'jpg' || ext === 'jpeg'
      ? 'image/jpeg'
      : ext === 'webp'
      ? 'image/webp'
      : ext === 'gif'
      ? 'image/gif'
      : 'image/png';

  const base64 = await entry.async('base64');
  const rawUrl = `data:${mime};base64,${base64}`;

  // Optimiser si image très lourde (> 800px)
  if (ext === 'svg') return rawUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.width <= 900) {
        resolve(rawUrl);
        return;
      }
      const scale = 900 / img.width;
      const canvas = document.createElement('canvas');
      canvas.width = 900;
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/png'));
      } else {
        resolve(rawUrl);
      }
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

function renderDocxParagraphToHtml(
  p: Element,
  relsMap: Record<string, string>,
  mediaMap: Record<string, string>,
  defaultFontCss: string
): { html: string; text: string; hasComplexShapes: boolean } {
  let hasComplexShapes = false;
  const pPr = getDirectChildrenByLocalName(p, 'pPr')[0];
  const jcEl = pPr ? getFirstDirectOrDescendant(pPr, 'jc') : null;
  const jcVal = getAttr(jcEl, 'val');
  const textAlign =
    jcVal === 'center' ? 'center' : jcVal === 'right' ? 'right' : jcVal === 'both' ? 'justify' : 'left';

  let innerHtml = '';
  let plainText = '';

  const runs = getElementsByLocalName(p, 'r');
  runs.forEach((r) => {
    const rPr = getDirectChildrenByLocalName(r, 'rPr')[0];
    const isBold = rPr ? getElementsByLocalName(rPr, 'b').some((el) => getAttr(el, 'val') !== '0' && getAttr(el, 'val') !== 'false') : false;
    const isItalic = rPr ? getElementsByLocalName(rPr, 'i').some((el) => getAttr(el, 'val') !== '0' && getAttr(el, 'val') !== 'false') : false;
    const isUnderline = rPr ? getElementsByLocalName(rPr, 'u').some((el) => getAttr(el, 'val') !== 'none') : false;

    const colorEl = rPr ? getFirstDirectOrDescendant(rPr, 'color') : null;
    const colorHex = normalizeWordColor(getAttr(colorEl, 'val'));

    const szEl = rPr ? getFirstDirectOrDescendant(rPr, 'sz') : null;
    const szVal = getAttr(szEl, 'val');
    const fontSizePt = szVal && !isNaN(Number(szVal)) ? Number(szVal) / 2 : null;

    const rFontsEl = rPr ? getFirstDirectOrDescendant(rPr, 'rFonts') : null;
    const rFontName = getAttr(rFontsEl, 'ascii') || getAttr(rFontsEl, 'hAnsi');
    const mappedFont = mapFontNameToCss(rFontName || undefined);

    // Détection d'images incorporées (DrawingML ou VML)
    const blips = getElementsByLocalName(r, 'blip');
    blips.forEach((blip) => {
      const rId = getAttr(blip, 'embed') || getAttr(blip, 'link');
      if (rId && relsMap[rId] && mediaMap[relsMap[rId]]) {
        const extentEl = getFirstDirectOrDescendant(r, 'extent');
        const cx = Number(getAttr(extentEl, 'cx') || 0);
        // 1 px ≈ 9525 EMU
        const widthPx = cx > 0 ? Math.min(620, Math.max(24, Math.round(cx / 9525))) : 160;
        innerHtml += `<img src="${mediaMap[relsMap[rId]]}" alt="" style="max-width:100%;width:${widthPx}px;height:auto;display:inline-block;vertical-align:middle;" />`;
      }
    });

    const vmlImgs = getElementsByLocalName(r, 'imagedata');
    vmlImgs.forEach((imgEl) => {
      const rId = getAttr(imgEl, 'id');
      if (rId && relsMap[rId] && mediaMap[relsMap[rId]]) {
        innerHtml += `<img src="${mediaMap[relsMap[rId]]}" alt="" style="max-height:70px;width:auto;display:inline-block;vertical-align:middle;" />`;
      }
    });

    // Détection de formes vectorielles Word complexes (wps:wsp, v:shape, v:rect) sans image
    if (
      blips.length === 0 &&
      vmlImgs.length === 0 &&
      (getElementsByLocalName(r, 'wsp').length > 0 ||
        getElementsByLocalName(r, 'rect').length > 0 ||
        getElementsByLocalName(r, 'shape').length > 0)
    ) {
      hasComplexShapes = true;
    }

    // Texte & sauts de ligne
    for (let i = 0; i < r.children.length; i++) {
      const child = r.children[i];
      if (child.localName === 't') {
        const txt = child.textContent || '';
        if (txt) {
          plainText += txt;
          const styles: string[] = [];
          if (mappedFont) styles.push(`font-family:${mappedFont.css}`);
          else styles.push(`font-family:${defaultFontCss}`);
          if (fontSizePt) styles.push(`font-size:${fontSizePt}pt`);
          if (colorHex) styles.push(`color:${colorHex}`);
          if (isBold) styles.push('font-weight:bold');
          if (isItalic) styles.push('font-style:italic');
          if (isUnderline) styles.push('text-decoration:underline');

          innerHtml += `<span style="${styles.join(';')}">${escapeHtml(txt)}</span>`;
        }
      } else if (child.localName === 'br') {
        plainText += '\n';
        innerHtml += '<br />';
      } else if (child.localName === 'tab') {
        plainText += '   ';
        innerHtml += '&nbsp;&nbsp;&nbsp;';
      }
    }
  });

  if (!innerHtml.trim()) {
    return { html: '', text: '', hasComplexShapes };
  }

  return {
    html: `<div style="text-align:${textAlign};margin:0 0 2px 0;line-height:1.25;">${innerHtml}</div>`,
    text: plainText.trim(),
    hasComplexShapes,
  };
}

function renderDocxPartToHtml(
  xmlText: string,
  relsMap: Record<string, string>,
  mediaMap: Record<string, string>,
  defaultFontCss: string
): { html: string; plainText: string; hasComplexShapes: boolean } {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const root = doc.documentElement;

  let html = '';
  const textLines: string[] = [];
  let hasComplexShapes = false;

  for (let i = 0; i < root.children.length; i++) {
    const child = root.children[i];
    if (child.localName === 'p') {
      const pRes = renderDocxParagraphToHtml(child, relsMap, mediaMap, defaultFontCss);
      if (pRes.html) html += pRes.html;
      if (pRes.text) textLines.push(pRes.text);
      if (pRes.hasComplexShapes) hasComplexShapes = true;
    } else if (child.localName === 'tbl') {
      const rows = getDirectChildrenByLocalName(child, 'tr');
      let tableHtml = '<table style="width:100%;border-collapse:collapse;margin:0;"><tbody>';
      rows.forEach((tr) => {
        const cells = getDirectChildrenByLocalName(tr, 'tc');
        const colWidthPct = cells.length > 0 ? Math.floor(100 / cells.length) : 100;
        tableHtml += '<tr>';
        cells.forEach((tc) => {
          const cellPs = getDirectChildrenByLocalName(tc, 'p');
          let cellHtml = '';
          cellPs.forEach((cp) => {
            const pRes = renderDocxParagraphToHtml(cp, relsMap, mediaMap, defaultFontCss);
            if (pRes.html) cellHtml += pRes.html;
            if (pRes.text) textLines.push(pRes.text);
            if (pRes.hasComplexShapes) hasComplexShapes = true;
          });
          tableHtml += `<td style="width:${colWidthPct}%;vertical-align:middle;padding:2px 4px;border:none;">${cellHtml}</td>`;
        });
        tableHtml += '</tr>';
      });
      tableHtml += '</tbody></table>';
      html += tableHtml;
    }
  }

  return {
    html: html.trim(),
    plainText: textLines.join('\n').trim(),
    hasComplexShapes,
  };
}

/**
 * Importe et extrait l'en-tête, le pied de page, les polices et couleurs d'un fichier Word (.docx).
 */
export async function parseDocxLetterhead(file: File): Promise<ParsedLetterheadResult> {
  const warnings: string[] = [];
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  // 1. Extraire thème et polices par défaut
  let detectedCssFont = 'Verdana, Geneva, sans-serif';
  let detectedFontLabel = 'Verdana';
  let detectedFontSizePt = 10;
  let primaryColor = '#0f172a';
  let accentColor = '#2563eb';

  const themeFile = zip.file('word/theme/theme1.xml');
  if (themeFile) {
    const themeXml = await themeFile.async('string');
    const parser = new DOMParser();
    const themeDoc = parser.parseFromString(themeXml, 'application/xml');

    const minorFont = getFirstDirectOrDescendant(themeDoc.documentElement, 'minorFont');
    const latin = minorFont ? getFirstDirectOrDescendant(minorFont, 'latin') : null;
    const typeface = getAttr(latin, 'typeface');
    const mapped = mapFontNameToCss(typeface || undefined);
    if (mapped) {
      detectedCssFont = mapped.css;
      detectedFontLabel = mapped.label;
    }

    const dk2 = getFirstDirectOrDescendant(themeDoc.documentElement, 'dk2');
    const dk2Color = dk2 ? getFirstDirectOrDescendant(dk2, 'srgbClr') : null;
    const dk2Hex = normalizeWordColor(getAttr(dk2Color, 'val'));
    if (dk2Hex) primaryColor = dk2Hex;

    const accent1 = getFirstDirectOrDescendant(themeDoc.documentElement, 'accent1');
    const accent1Color = accent1 ? getFirstDirectOrDescendant(accent1, 'srgbClr') : null;
    const accent1Hex = normalizeWordColor(getAttr(accent1Color, 'val'));
    if (accent1Hex) accentColor = accent1Hex;
  }

  const stylesFile = zip.file('word/styles.xml');
  if (stylesFile) {
    const stylesXml = await stylesFile.async('string');
    const parser = new DOMParser();
    const stylesDoc = parser.parseFromString(stylesXml, 'application/xml');
    const docDefaults = getFirstDirectOrDescendant(stylesDoc.documentElement, 'docDefaults');
    if (docDefaults) {
      const rFonts = getFirstDirectOrDescendant(docDefaults, 'rFonts');
      const fontName = getAttr(rFonts, 'ascii') || getAttr(rFonts, 'hAnsi');
      const mapped = mapFontNameToCss(fontName || undefined);
      if (mapped) {
        detectedCssFont = mapped.css;
        detectedFontLabel = mapped.label;
      }

      const sz = getFirstDirectOrDescendant(docDefaults, 'sz');
      const szVal = getAttr(sz, 'val');
      if (szVal && !isNaN(Number(szVal))) {
        const pt = Number(szVal) / 2;
        if (pt >= 8 && pt <= 14) detectedFontSizePt = pt;
      }
    }
  }

  // 2. Extraire tous les médias images
  const mediaMap: Record<string, string> = {};
  const mediaFiles = Object.keys(zip.files).filter((path) => path.startsWith('word/media/'));
  for (const mPath of mediaFiles) {
    const shortKey = mPath.replace(/^word\//, '');
    const dataUrl = await convertZipImageToDataUrl(zip, mPath);
    if (dataUrl) {
      mediaMap[shortKey] = dataUrl;
      mediaMap[mPath] = dataUrl;
    }
  }

  // 3. Lire les en-têtes (header1, header2, header3)
  let headerHtml = '';
  let hasComplexShapes = false;
  const headerCandidates = ['header1.xml', 'header2.xml', 'header3.xml'];
  for (const hName of headerCandidates) {
    const hFile = zip.file(`word/${hName}`);
    if (!hFile) continue;
    const hXml = await hFile.async('string');
    const relsFile = zip.file(`word/_rels/${hName}.rels`);
    const relsMap = relsFile ? parseRelsXml(await relsFile.async('string')) : {};
    const parsed = renderDocxPartToHtml(hXml, relsMap, mediaMap, detectedCssFont);
    if (parsed.hasComplexShapes) hasComplexShapes = true;
    if (parsed.html && !headerHtml) {
      headerHtml = parsed.html;
    }
  }

  // 4. Lire les pieds de page (footer1, footer2, footer3)
  let footerHtml = '';
  let footerTextFallback = '';
  const footerCandidates = ['footer1.xml', 'footer2.xml', 'footer3.xml'];
  for (const fName of footerCandidates) {
    const fFile = zip.file(`word/${fName}`);
    if (!fFile) continue;
    const fXml = await fFile.async('string');
    const relsFile = zip.file(`word/_rels/${fName}.rels`);
    const relsMap = relsFile ? parseRelsXml(await relsFile.async('string')) : {};
    const parsed = renderDocxPartToHtml(fXml, relsMap, mediaMap, detectedCssFont);
    if (parsed.hasComplexShapes) hasComplexShapes = true;
    if (parsed.html && !footerHtml) {
      footerHtml = parsed.html;
      footerTextFallback = parsed.plainText;
    }
  }

  if (!headerHtml && !footerHtml) {
    warnings.push(
      "Aucun en-tête ni pied de page structuré n'a été trouvé dans ce fichier Word. Assurez-vous que votre logo/texte est bien placé dans les zones En-tête/Pied de page du document Word, ou exportez le document en PDF puis importez le PDF."
    );
  }

  if (hasComplexShapes) {
    warnings.push(
      'Ce document Word contient des formes vectorielles ou zones flottantes complexes. Si un bandeau ou une bordure ne s’affiche pas à l’identique, enregistrez votre document Word en PDF (Fichier > Enregistrer sous > PDF) et importez le PDF ici pour un rendu 100 % identique.'
    );
  }

  return {
    charter: {
      enabled: true,
      sourceType: 'docx',
      sourceFileName: file.name,
      importedAt: new Date().toISOString(),
      layoutMode: 'header_footer',
      headerHtml: headerHtml || undefined,
      headerRepeatOnAllPages: true,
      footerHtml: footerHtml || undefined,
      footerRepeatOnAllPages: true,
      fontFamily: detectedCssFont,
      fontSizePt: detectedFontSizePt,
      lineHeight: 1.28,
      primaryColor,
      accentColor,
      textColor: '#1e293b',
      showContractSubtitle: true,
    },
    detectedFontLabel,
    footerTextFallback: footerTextFallback || undefined,
    hasComplexShapes,
    warnings,
  };
}
