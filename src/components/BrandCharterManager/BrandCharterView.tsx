import React, { useState, useRef } from 'react';
import {
  Palette,
  Upload,
  FileText,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Trash2,
  Save,
  Eye,
  Building2,
  Layers,
  Type,
  SlidersHorizontal,
  Copy,
  RefreshCw,
  Image as ImageIcon,
  Download,
} from 'lucide-react';
import { BrandCharter, Establishment } from '../../types';
import {
  parsePdfLetterhead,
  parseDocxLetterhead,
  parseImageAsset,
  cropLetterheadZonesFromFullPage,
} from '../../utils/letterheadParser';

interface BrandCharterViewProps {
  establishments: Establishment[];
  defaultEstablishmentId?: string;
  onUpdateEstablishment: (id: string, updated: Partial<Establishment>) => void;
  onExportExcel: () => void;
}

const DEFAULT_CHARTER: BrandCharter = {
  enabled: false,
  layoutMode: 'header_footer',
  headerCropPercent: 15,
  footerCropPercent: 11,
  headerRepeatOnAllPages: true,
  footerRepeatOnAllPages: true,
  pageMarginTopMm: 38,
  pageMarginBottomMm: 26,
  pageMarginSideMm: 15,
  fontFamily: 'Verdana, Geneva, sans-serif',
  fontSizePt: 10,
  lineHeight: 1.28,
  primaryColor: '#0f172a',
  accentColor: '#2563eb',
  textColor: '#1e293b',
  showContractSubtitle: true,
};

const FONT_OPTIONS = [
  { label: 'Verdana (Standard actuel)', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Calibri / Sans-serif moderne', value: 'Calibri, "Segoe UI", Arial, sans-serif' },
  { label: 'Arial / Helvetica', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Segoe UI', value: '"Segoe UI", Arial, sans-serif' },
  { label: 'Roboto', value: 'Roboto, Arial, sans-serif' },
  { label: 'Montserrat', value: 'Montserrat, Arial, sans-serif' },
  { label: 'Georgia (Sérif élégant)', value: 'Georgia, Cambria, "Times New Roman", serif' },
  { label: 'Times New Roman (Classique juridique)', value: '"Times New Roman", Times, Georgia, serif' },
  { label: 'Tahoma', value: 'Tahoma, Geneva, sans-serif' },
];

export const BrandCharterView: React.FC<BrandCharterViewProps> = ({
  establishments,
  defaultEstablishmentId,
  onUpdateEstablishment,
  onExportExcel,
}) => {
  const [selectedEstId, setSelectedEstId] = useState<string>(
    defaultEstablishmentId || establishments[0]?.id || 'etab-1'
  );

  const activeEst = establishments.find((e) => e.id === selectedEstId) || establishments[0];

  const [charter, setCharter] = useState<BrandCharter>(() => ({
    ...DEFAULT_CHARTER,
    ...(activeEst?.brandCharter || {}),
  }));

  const prevEstIdRef = useRef<string>(selectedEstId);
  if (prevEstIdRef.current !== selectedEstId) {
    prevEstIdRef.current = selectedEstId;
    const nextEst = establishments.find((e) => e.id === selectedEstId) || establishments[0];
    setCharter({
      ...DEFAULT_CHARTER,
      ...(nextEst?.brandCharter || {}),
    });
  }

  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseStatus, setParseStatus] = useState<{
    type: 'success' | 'warning' | 'error';
    title: string;
    details: string[];
  } | null>(null);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);

  const mainFileInputRef = useRef<HTMLInputElement>(null);
  const headerImgInputRef = useRef<HTMLInputElement>(null);
  const footerImgInputRef = useRef<HTMLInputElement>(null);
  const fullBgInputRef = useRef<HTMLInputElement>(null);

  const handleSelectEstablishment = (estId: string) => {
    setSelectedEstId(estId);
    const nextEst = establishments.find((e) => e.id === estId);
    setCharter({
      ...DEFAULT_CHARTER,
      ...(nextEst?.brandCharter || {}),
    });
    setParseStatus(null);
    setSaveBanner(null);
  };

  const handleImportDocument = async (file: File) => {
    if (!file) return;
    setIsParsing(true);
    setParseStatus(null);

    try {
      const nameLower = file.name.toLowerCase();

      if (nameLower.endsWith('.pdf') || file.type === 'application/pdf') {
        const res = await parsePdfLetterhead(file);
        const nextCharter: BrandCharter = {
          ...DEFAULT_CHARTER,
          ...res.charter,
        };
        setCharter(nextCharter);
        onUpdateEstablishment(activeEst.id, { brandCharter: nextCharter });

        const details: string[] = [
          `En-tête et pied de page extraits automatiquement (${nextCharter.headerCropPercent}% haut / ${nextCharter.footerCropPercent}% bas).`,
          `Police détectée : ${res.detectedFontLabel || 'Verdana'} • Couleur dominante : ${nextCharter.primaryColor}.`,
          ...res.warnings,
        ];
        setParseStatus({
          type: res.warnings.length > 0 ? 'warning' : 'success',
          title: `Modèle PDF « ${file.name} » importé et activé !`,
          details,
        });
      } else if (
        nameLower.endsWith('.docx') ||
        file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      ) {
        const res = await parseDocxLetterhead(file);
        const nextCharter: BrandCharter = {
          ...DEFAULT_CHARTER,
          ...res.charter,
        };
        setCharter(nextCharter);
        onUpdateEstablishment(activeEst.id, { brandCharter: nextCharter });

        const details: string[] = [];
        if (nextCharter.headerHtml) details.push('En-tête Word extrait (textes, tableaux et images intégrées).');
        if (nextCharter.footerHtml) details.push('Pied de page Word extrait.');
        details.push(
          `Police détectée : ${res.detectedFontLabel || 'Verdana'} (${nextCharter.fontSizePt}pt) • Couleur thème : ${nextCharter.primaryColor}.`
        );
        details.push(...res.warnings);

        setParseStatus({
          type: res.warnings.length > 0 ? 'warning' : 'success',
          title: `Modèle Word « ${file.name} » importé et activé !`,
          details,
        });
      } else if (nameLower.endsWith('.doc')) {
        setParseStatus({
          type: 'error',
          title: 'Ancien format .doc non supporté directement',
          details: [
            "L'ancien format binaire .doc (Word 97-2003) ne peut pas être lu directement dans le navigateur.",
            'Ouvrez votre document dans Word et enregistrez-le au format .pdf (recommandé) ou .docx, puis réimportez-le ici.',
          ],
        });
      } else if (file.type.startsWith('image/')) {
        const imgUrl = await parseImageAsset(file, 1400);
        const nextCharter: BrandCharter = {
          ...charter,
          enabled: true,
          sourceType: 'manual',
          sourceFileName: file.name,
          importedAt: new Date().toISOString(),
          layoutMode: 'header_footer',
          headerImageUrl: imgUrl,
        };
        setCharter(nextCharter);
        onUpdateEstablishment(activeEst.id, { brandCharter: nextCharter });
        setParseStatus({
          type: 'success',
          title: `Bandeau d'en-tête « ${file.name} » importé !`,
          details: ["L'image a été appliquée en en-tête de la charte graphique."],
        });
      } else {
        setParseStatus({
          type: 'error',
          title: 'Format de fichier non reconnu',
          details: ['Veuillez importer un fichier PDF (.pdf), Word (.docx) ou une image (.png, .jpg).'],
        });
      }
    } catch (err: any) {
      console.error('Erreur import charte graphique:', err);
      setParseStatus({
        type: 'error',
        title: "Impossible d'analyser ce document",
        details: [
          err?.message || 'Vérifiez que le fichier n’est pas protégé par mot de passe ou corrompu.',
          'Astuce : vous pouvez exporter votre modèle Word en PDF et l’importer ici.',
        ],
      });
    } finally {
      setIsParsing(false);
    }
  };

  const handleCropChange = async (newHeaderPct: number, newFooterPct: number) => {
    const updated: BrandCharter = {
      ...charter,
      headerCropPercent: newHeaderPct,
      footerCropPercent: newFooterPct,
    };
    setCharter(updated);

    if (charter.fullPageBackgroundUrl) {
      try {
        const cropped = await cropLetterheadZonesFromFullPage(
          charter.fullPageBackgroundUrl,
          newHeaderPct,
          newFooterPct
        );
        setCharter((prev) => ({
          ...prev,
          headerCropPercent: newHeaderPct,
          footerCropPercent: newFooterPct,
          headerImageUrl: cropped.headerImageUrl,
          footerImageUrl: cropped.footerImageUrl,
        }));
      } catch (err) {
        console.warn('Erreur lors du recadrage :', err);
      }
    }
  };

  const handleUploadSpecificImage = async (
    file: File,
    target: 'headerImageUrl' | 'footerImageUrl' | 'fullPageBackgroundUrl'
  ) => {
    try {
      const dataUrl = await parseImageAsset(file, target === 'fullPageBackgroundUrl' ? 1240 : 1200);
      setCharter((prev) => ({
        ...prev,
        enabled: true,
        [target]: dataUrl,
      }));
    } catch (err) {
      console.error('Erreur image :', err);
    }
  };

  const handleSave = () => {
    onUpdateEstablishment(activeEst.id, { brandCharter: charter });
    setSaveBanner(`Charte graphique enregistrée pour ${activeEst.shortName || activeEst.name} !`);
    setTimeout(() => setSaveBanner(null), 3500);
  };

  const handleApplyToAllEstablishments = () => {
    establishments.forEach((est) => {
      onUpdateEstablishment(est.id, { brandCharter: { ...charter } });
    });
    setSaveBanner(`Charte graphique appliquée à l'ensemble des ${establishments.length} établissements !`);
    setTimeout(() => setSaveBanner(null), 3500);
  };

  const handleResetCharter = () => {
    if (window.confirm('Réinitialiser la charte graphique de cet établissement et revenir à la mise en page par défaut ?')) {
      const reset: BrandCharter = { ...DEFAULT_CHARTER, enabled: false };
      setCharter(reset);
      onUpdateEstablishment(activeEst.id, { brandCharter: reset });
      setParseStatus(null);
      setSaveBanner('Charte réinitialisée sur le style standard par défaut.');
      setTimeout(() => setSaveBanner(null), 3000);
    }
  };

  const previewFont = charter.fontFamily || 'Verdana, Geneva, sans-serif';
  const previewPrimary = charter.primaryColor || '#0f172a';
  const previewAccent = charter.accentColor || '#2563eb';
  const previewText = charter.textColor || '#1e293b';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Card */}
      <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-purple-600 text-xs font-bold uppercase tracking-wider mb-1">
              <Palette className="w-4 h-4" />
              <span>Identité Visuelle & Papier à En-tête</span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-500 font-normal">Import PDF ou Word (.docx)</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">
              Charte Graphique des Contrats
            </h1>
            <p className="text-xs text-slate-600 mt-1 max-w-3xl leading-relaxed">
              Importez le <strong>document papier à en-tête officiel (PDF ou Word .docx)</strong> de votre entreprise. L'outil récupère automatiquement l'en-tête, le pied de page, la police et les couleurs pour habiller tous vos contrats générés, sans rien coder en dur.
            </p>
          </div>

          <button
            onClick={onExportExcel}
            className="inline-flex items-center px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-xs self-start md:self-auto shrink-0 cursor-pointer"
            title="Télécharger la sauvegarde Excel intégrant la charte graphique"
          >
            <Download className="w-4 h-4 mr-2" />
            Sauvegarder dans Excel
          </button>
        </div>

        {saveBanner && (
          <div className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-semibold">{saveBanner}</span>
          </div>
        )}
      </div>

      {/* Establishment Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {establishments.map((est) => {
          const isSelected = est.id === selectedEstId;
          const isCharterEnabled = Boolean(est.brandCharter?.enabled);

          return (
            <button
              key={est.id}
              type="button"
              onClick={() => handleSelectEstablishment(est.id)}
              className={`p-4 rounded-xl border text-left transition flex flex-col justify-between cursor-pointer ${
                isSelected
                  ? 'bg-purple-50/70 border-purple-500 shadow-xs ring-2 ring-purple-500/20'
                  : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center space-x-2.5">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isSelected ? 'bg-purple-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 leading-tight">
                      {est.shortName || est.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 line-clamp-1">{est.companyName}</p>
                  </div>
                </div>

                <span
                  className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border shrink-0 ${
                    isCharterEnabled
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                >
                  {isCharterEnabled ? 'Charte active' : 'Standard'}
                </span>
              </div>

              {est.brandCharter?.sourceFileName && (
                <div className="mt-2.5 pt-2 border-t border-slate-200/70 text-[10px] text-slate-500 truncate">
                  Modèle : <span className="font-semibold text-slate-700">{est.brandCharter.sourceFileName}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Settings Column (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* STEP 1: Import PDF or Word */}
          <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-1 rounded-md bg-purple-100 text-purple-700">
                  <Upload className="w-3.5 h-3.5" />
                </div>
                <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                  1. Importer un Document En-tête (PDF ou Word)
                </h2>
              </div>
              <label className="inline-flex items-center space-x-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={charter.enabled}
                  onChange={(e) => setCharter({ ...charter, enabled: e.target.checked })}
                  className="w-4 h-4 rounded text-purple-600 focus:ring-purple-500"
                />
                <span className="text-xs font-bold text-slate-800">
                  Activer la charte
                </span>
              </label>
            </div>

            <div className="p-5 space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) handleImportDocument(file);
                }}
                onClick={() => !isParsing && mainFileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition ${
                  isDragging
                    ? 'border-purple-500 bg-purple-50/70'
                    : 'border-slate-300 hover:border-purple-400 bg-slate-50/50'
                }`}
              >
                <input
                  ref={mainFileInputRef}
                  type="file"
                  accept=".pdf,.docx,image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImportDocument(file);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                {isParsing ? (
                  <div className="py-3 space-y-2">
                    <RefreshCw className="w-8 h-8 mx-auto text-purple-600 animate-spin" />
                    <p className="text-xs font-bold text-purple-900">
                      Analyse et extraction de la charte graphique en cours...
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="w-12 h-12 mx-auto rounded-full bg-purple-100 text-purple-600 flex items-center justify-center">
                      <FileText className="w-6 h-6" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-purple-700 hover:underline">
                        Cliquez pour sélectionner un fichier PDF ou Word (.docx)
                      </span>
                      <span className="text-xs text-slate-600"> ou glissez-déposez le document ici</span>
                    </div>
                    <p className="text-[11px] text-slate-500 max-w-md mx-auto">
                      <strong>Conseil :</strong> Le format <strong>PDF (.pdf)</strong> garantit un rendu 100 % fidèle aux bandeaux, logos et couleurs de votre document d'origine. Le format <strong>Word (.docx)</strong> extrait automatiquement les en-têtes, pieds de page, polices et couleurs.
                    </p>
                  </div>
                )}
              </div>

              {parseStatus && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                    parseStatus.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : parseStatus.type === 'warning'
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    {parseStatus.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                    {parseStatus.type === 'warning' && <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />}
                    {parseStatus.type === 'error' && <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />}
                    <span>{parseStatus.title}</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-0.5 text-[11px]">
                    {parseStatus.details.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          {/* STEP 2: Layout Mode & Header/Footer Extraction */}
          <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-1 rounded-md bg-blue-100 text-blue-700">
                  <Layers className="w-3.5 h-3.5" />
                </div>
                <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                  2. Intégration de l'En-tête & Pied de Page
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">Mode de mise en page</span>
            </div>

            <div className="p-5 space-y-5">
              {/* Layout Mode Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div
                  onClick={() => setCharter({ ...charter, layoutMode: 'header_footer', enabled: true })}
                  className={`p-3.5 rounded-xl border cursor-pointer transition ${
                    charter.layoutMode === 'header_footer'
                      ? 'bg-blue-50/70 border-blue-500 ring-2 ring-blue-500/20'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                    <span>En-tête & Pied de page extraits</span>
                    {charter.layoutMode === 'header_footer' && (
                      <span className="w-2 h-2 rounded-full bg-blue-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Idéal pour les contrats multi-pages : le texte s'écoule naturellement entre l'en-tête et le pied de page.
                  </p>
                </div>

                <div
                  onClick={() => setCharter({ ...charter, layoutMode: 'full_page_background', enabled: true })}
                  className={`p-3.5 rounded-xl border cursor-pointer transition ${
                    charter.layoutMode === 'full_page_background'
                      ? 'bg-purple-50/70 border-purple-500 ring-2 ring-purple-500/20'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                    <span>Papier à en-tête A4 complet (Fond)</span>
                    {charter.layoutMode === 'full_page_background' && (
                      <span className="w-2 h-2 rounded-full bg-purple-600" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                    Idéal si votre modèle comporte des bandeaux latéraux, un cadre complet ou un filigrane en fond de page.
                  </p>
                </div>
              </div>

              {charter.layoutMode === 'header_footer' ? (
                <div className="space-y-4">
                  {/* PDF Crop Sliders if fullPageBackgroundUrl exists */}
                  {charter.fullPageBackgroundUrl && (
                    <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                        <span>Ajuster le découpage automatique du PDF</span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                            <span>Hauteur En-tête</span>
                            <span className="font-mono text-blue-700">{charter.headerCropPercent ?? 15}%</span>
                          </div>
                          <input
                            type="range"
                            min={4}
                            max={38}
                            value={charter.headerCropPercent ?? 15}
                            onChange={(e) =>
                              handleCropChange(Number(e.target.value), charter.footerCropPercent ?? 11)
                            }
                            className="w-full accent-blue-600"
                          />
                        </div>

                        <div>
                          <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                            <span>Hauteur Pied de page</span>
                            <span className="font-mono text-blue-700">{charter.footerCropPercent ?? 11}%</span>
                          </div>
                          <input
                            type="range"
                            min={4}
                            max={32}
                            value={charter.footerCropPercent ?? 11}
                            onChange={(e) =>
                              handleCropChange(charter.headerCropPercent ?? 15, Number(e.target.value))
                            }
                            className="w-full accent-blue-600"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Repeat options */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex items-center space-x-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={charter.headerRepeatOnAllPages ?? true}
                        onChange={(e) => setCharter({ ...charter, headerRepeatOnAllPages: e.target.checked })}
                        className="w-4 h-4 rounded text-blue-600"
                      />
                      <span className="text-xs font-semibold text-slate-700">
                        Répéter l'en-tête sur chaque page
                      </span>
                    </label>

                    <label className="flex items-center space-x-2.5 p-3 rounded-lg border border-slate-200 bg-slate-50/50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={charter.footerRepeatOnAllPages ?? true}
                        onChange={(e) => setCharter({ ...charter, footerRepeatOnAllPages: e.target.checked })}
                        className="w-4 h-4 rounded text-blue-600"
                      />
                      <span className="text-xs font-semibold text-slate-700">
                        Répéter le pied de page sur chaque page
                      </span>
                    </label>
                  </div>

                  {/* Individual Header & Footer Blocks */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Header asset */}
                    <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                          Zone En-tête active
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            ref={headerImgInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadSpecificImage(f, 'headerImageUrl');
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => headerImgInputRef.current?.click()}
                            className="px-2 py-1 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 rounded text-slate-700 cursor-pointer"
                          >
                            Image
                          </button>
                          {(charter.headerImageUrl || charter.headerHtml) && (
                            <button
                              type="button"
                              onClick={() =>
                                setCharter({ ...charter, headerImageUrl: undefined, headerHtml: undefined })
                              }
                              className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Supprimer l'en-tête"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {charter.headerImageUrl ? (
                        <div className="bg-white border border-slate-200 rounded p-2 flex items-center justify-center max-h-24 overflow-hidden">
                          <img
                            src={charter.headerImageUrl}
                            alt="En-tête"
                            className="max-h-20 w-auto object-contain"
                          />
                        </div>
                      ) : charter.headerHtml ? (
                        <div
                          className="bg-white border border-slate-200 rounded p-2 max-h-24 overflow-auto text-[10px]"
                          dangerouslySetInnerHTML={{ __html: charter.headerHtml }}
                        />
                      ) : (
                        <div className="text-[11px] text-slate-400 italic py-4 text-center bg-slate-50 rounded border border-dashed border-slate-200">
                          Aucun en-tête importé (reprendra le logo des paramètres)
                        </div>
                      )}
                    </div>

                    {/* Footer asset */}
                    <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700">
                          Zone Pied de page active
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            ref={footerImgInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadSpecificImage(f, 'footerImageUrl');
                              e.target.value = '';
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => footerImgInputRef.current?.click()}
                            className="px-2 py-1 text-[10px] font-semibold bg-slate-100 hover:bg-slate-200 rounded text-slate-700 cursor-pointer"
                          >
                            Image
                          </button>
                          {(charter.footerImageUrl || charter.footerHtml) && (
                            <button
                              type="button"
                              onClick={() =>
                                setCharter({ ...charter, footerImageUrl: undefined, footerHtml: undefined })
                              }
                              className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                              title="Supprimer le pied de page"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {charter.footerImageUrl ? (
                        <div className="bg-white border border-slate-200 rounded p-2 flex items-center justify-center max-h-24 overflow-hidden">
                          <img
                            src={charter.footerImageUrl}
                            alt="Pied de page"
                            className="max-h-20 w-auto object-contain"
                          />
                        </div>
                      ) : charter.footerHtml ? (
                        <div
                          className="bg-white border border-slate-200 rounded p-2 max-h-24 overflow-auto text-[10px]"
                          dangerouslySetInnerHTML={{ __html: charter.footerHtml }}
                        />
                      ) : (
                        <div className="text-[11px] text-slate-400 italic py-4 text-center bg-slate-50 rounded border border-dashed border-slate-200">
                          Aucun pied de page importé (reprendra la mention des paramètres)
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                /* Full page background settings */
                <div className="p-4 bg-purple-50/40 rounded-xl border border-purple-200 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-purple-900 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-purple-700" />
                      Marges d'impression du texte sur le papier à en-tête A4
                    </span>
                    <div>
                      <input
                        ref={fullBgInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleUploadSpecificImage(f, 'fullPageBackgroundUrl');
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fullBgInputRef.current?.click()}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-purple-300 text-purple-800 rounded hover:bg-purple-50 cursor-pointer"
                      >
                        Changer l'image A4
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                        <span>Marge Haute</span>
                        <span className="font-mono text-purple-700">{charter.pageMarginTopMm ?? 38} mm</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={85}
                        value={charter.pageMarginTopMm ?? 38}
                        onChange={(e) => setCharter({ ...charter, pageMarginTopMm: Number(e.target.value) })}
                        className="w-full accent-purple-600"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                        <span>Marge Basse</span>
                        <span className="font-mono text-purple-700">{charter.pageMarginBottomMm ?? 26} mm</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={70}
                        value={charter.pageMarginBottomMm ?? 26}
                        onChange={(e) => setCharter({ ...charter, pageMarginBottomMm: Number(e.target.value) })}
                        className="w-full accent-purple-600"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                        <span>Marges Latérales</span>
                        <span className="font-mono text-purple-700">{charter.pageMarginSideMm ?? 15} mm</span>
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={40}
                        value={charter.pageMarginSideMm ?? 15}
                        onChange={(e) => setCharter({ ...charter, pageMarginSideMm: Number(e.target.value) })}
                        className="w-full accent-purple-600"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* STEP 3: Typography & Brand Colors */}
          <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="p-1 rounded-md bg-emerald-100 text-emerald-700">
                  <Type className="w-3.5 h-3.5" />
                </div>
                <h2 className="text-xs font-extrabold text-slate-900 uppercase tracking-wide">
                  3. Typographie & Couleurs de la Charte
                </h2>
              </div>
              <span className="text-[11px] text-slate-500">Appliquées à tout le contrat</span>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Police du document
                  </label>
                  <select
                    value={charter.fontFamily || 'Verdana, Geneva, sans-serif'}
                    onChange={(e) => setCharter({ ...charter, fontFamily: e.target.value })}
                    className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Taille texte (pt)
                  </label>
                  <input
                    type="number"
                    step={0.5}
                    min={8}
                    max={13}
                    value={charter.fontSizePt ?? 10}
                    onChange={(e) => setCharter({ ...charter, fontSizePt: parseFloat(e.target.value) || 10 })}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Interligne
                  </label>
                  <input
                    type="number"
                    step={0.05}
                    min={1.1}
                    max={1.8}
                    value={charter.lineHeight ?? 1.28}
                    onChange={(e) => setCharter({ ...charter, lineHeight: parseFloat(e.target.value) || 1.28 })}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Couleur titres & bordures
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={previewPrimary}
                      onChange={(e) => setCharter({ ...charter, primaryColor: e.target.value })}
                      className="w-9 h-8 rounded border border-slate-300 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={previewPrimary}
                      onChange={(e) => setCharter({ ...charter, primaryColor: e.target.value })}
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Couleur d'accentuation
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={previewAccent}
                      onChange={(e) => setCharter({ ...charter, accentColor: e.target.value })}
                      className="w-9 h-8 rounded border border-slate-300 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={previewAccent}
                      onChange={(e) => setCharter({ ...charter, accentColor: e.target.value })}
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Couleur corps de texte
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={previewText}
                      onChange={(e) => setCharter({ ...charter, textColor: e.target.value })}
                      className="w-9 h-8 rounded border border-slate-300 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={previewText}
                      onChange={(e) => setCharter({ ...charter, textColor: e.target.value })}
                      className="flex-1 px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-center space-x-2.5 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={charter.showContractSubtitle ?? true}
                  onChange={(e) => setCharter({ ...charter, showContractSubtitle: e.target.checked })}
                  className="w-4 h-4 rounded text-purple-600"
                />
                <span className="text-xs text-slate-700 font-medium">
                  Afficher le bandeau résumé sous le titre du contrat (Statut • Métier • Régime)
                </span>
              </label>
            </div>
          </div>

          {/* Action Bar */}
          <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleResetCharter}
                className="inline-flex items-center px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1.5 text-slate-500" />
                Style par défaut
              </button>

              {establishments.length > 1 && (
                <button
                  type="button"
                  onClick={handleApplyToAllEstablishments}
                  className="inline-flex items-center px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-purple-300 hover:bg-purple-50 text-purple-800 transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 mr-1.5" />
                  Appliquer à tous les établissements
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center px-5 py-2.5 text-xs font-bold rounded-lg bg-purple-600 hover:bg-purple-700 text-white transition shadow-sm space-x-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Enregistrer la charte graphique</span>
            </button>
          </div>
        </div>

        {/* Right Column: Live A4 Preview (5 cols) */}
        <div className="lg:col-span-5">
          <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden sticky top-20">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Eye className="w-4 h-4 text-purple-400" />
                <h3 className="text-xs font-bold uppercase tracking-wider">Aperçu Contrat avec Charte</h3>
              </div>
              <span
                className={`text-[10px] px-2 py-0.5 rounded font-semibold border ${
                  charter.enabled
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
              >
                {charter.enabled ? 'Charte appliquée' : 'Style standard'}
              </span>
            </div>

            <div className="p-4 sm:p-5 bg-slate-200/80">
              {/* Simulated A4 Page */}
              <div
                className="bg-white shadow-lg border border-slate-300 rounded-xs relative overflow-hidden flex flex-col justify-between min-h-[540px]"
                style={{
                  fontFamily: previewFont,
                  color: previewText,
                  ...(charter.enabled && charter.layoutMode === 'full_page_background' && charter.fullPageBackgroundUrl
                    ? {
                        backgroundImage: `url(${charter.fullPageBackgroundUrl})`,
                        backgroundSize: '100% 100%',
                        backgroundRepeat: 'no-repeat',
                        paddingTop: `${Math.round((charter.pageMarginTopMm ?? 38) * 1.6)}px`,
                        paddingBottom: `${Math.round((charter.pageMarginBottomMm ?? 26) * 1.6)}px`,
                        paddingLeft: `${Math.round((charter.pageMarginSideMm ?? 15) * 1.5)}px`,
                        paddingRight: `${Math.round((charter.pageMarginSideMm ?? 15) * 1.5)}px`,
                      }
                    : { padding: '20px' }),
                }}
              >
                <div>
                  {/* Header in header_footer mode */}
                  {(!charter.enabled || charter.layoutMode === 'header_footer') && (
                    <div className="mb-3">
                      {charter.enabled && charter.headerImageUrl ? (
                        <img
                          src={charter.headerImageUrl}
                          alt="En-tête charte"
                          className="w-full h-auto object-contain block"
                        />
                      ) : charter.enabled && charter.headerHtml ? (
                        <div
                          className="border-b border-slate-200 pb-2 text-[10px]"
                          dangerouslySetInnerHTML={{ __html: charter.headerHtml }}
                        />
                      ) : activeEst?.logoUrl ? (
                        <div className="pb-2 border-b border-slate-200">
                          <img src={activeEst.logoUrl} alt="Logo" className="max-h-10 object-contain" />
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* Document Title */}
                  <div
                    className="text-center my-2 py-1.5"
                    style={{
                      borderTop: `1px solid ${charter.enabled ? previewPrimary : '#cbd5e1'}`,
                      borderBottom: `1px solid ${charter.enabled ? previewPrimary : '#cbd5e1'}`,
                    }}
                  >
                    <div
                      className="font-bold uppercase tracking-wide text-[11px]"
                      style={{ color: charter.enabled ? previewPrimary : '#0f172a' }}
                    >
                      CONTRAT DE TRAVAIL À DURÉE INDÉTERMINÉE
                    </div>
                    {(charter.showContractSubtitle ?? true) && (
                      <div className="text-[8.5px] text-slate-500 mt-0.5">
                        Statut : CONDUCTEUR • Métier : Conducteur Receveur • Temps Complet (35h/sem)
                      </div>
                    )}
                  </div>

                  {/* Parties snippet */}
                  <div
                    className="my-2.5 p-2.5 rounded text-[8.5px] leading-snug"
                    style={{
                      backgroundColor: '#f8fafc',
                      border: `1px solid ${charter.enabled ? previewAccent + '40' : '#e2e8f0'}`,
                      borderLeft: charter.enabled ? `3px solid ${previewAccent}` : '1px solid #e2e8f0',
                    }}
                  >
                    <div className="font-bold mb-1" style={{ color: charter.enabled ? previewPrimary : '#0f172a' }}>
                      ENTRE LES SOUSSIGNÉS :
                    </div>
                    <div>La société {activeEst?.companyName || 'Entreprise'}, représentée par {activeEst?.director}...</div>
                    <div className="mt-1">ET : M. Alexandre DUBOIS, demeurant à Lyon...</div>
                  </div>

                  {/* Sample Articles */}
                  <div className="space-y-2.5 my-3">
                    <div>
                      <div
                        className="font-bold uppercase text-[9px] pb-0.5 mb-1"
                        style={{
                          color: charter.enabled ? previewPrimary : '#0f172a',
                          borderBottom: `1px solid ${charter.enabled ? previewAccent + '40' : '#e2e8f0'}`,
                        }}
                      >
                        Article 1 - Engagement et Qualification
                      </div>
                      <p className="text-[8.5px]" style={{ lineHeight: charter.lineHeight ?? 1.28 }}>
                        La société engage le salarié sous le statut de Conducteur, coefficient 140. Le présent contrat respecte l'identité graphique et typographique définie dans votre charte.
                      </p>
                    </div>

                    <div>
                      <div
                        className="font-bold uppercase text-[9px] pb-0.5 mb-1"
                        style={{
                          color: charter.enabled ? previewPrimary : '#0f172a',
                          borderBottom: `1px solid ${charter.enabled ? previewAccent + '40' : '#e2e8f0'}`,
                        }}
                      >
                        Article 2 - Rémunération
                      </div>
                      <p className="text-[8.5px]" style={{ lineHeight: charter.lineHeight ?? 1.28 }}>
                        En contrepartie de ses fonctions, le salarié percevra une rémunération brute mensuelle calculée selon les paramètres de l'établissement.
                      </p>
                    </div>
                  </div>

                  {/* Mini signatures */}
                  <div
                    className="mt-3 pt-2 grid grid-cols-2 gap-2"
                    style={{ borderTop: `1.5px solid ${charter.enabled ? previewPrimary : '#0f172a'}` }}
                  >
                    <div className="border border-slate-300 bg-slate-50 rounded p-2 h-12 flex flex-col justify-between">
                      <span className="text-[8px] font-bold uppercase" style={{ color: previewPrimary }}>
                        Pour la Société
                      </span>
                      <span className="text-[7px] text-slate-400 italic">Signature autorisée</span>
                    </div>
                    <div className="border border-slate-300 bg-slate-50 rounded p-2 h-12 flex flex-col justify-between">
                      <span className="text-[8px] font-bold uppercase" style={{ color: previewPrimary }}>
                        Le Salarié
                      </span>
                      <span className="text-[7px] text-slate-400 italic">Lu et approuvé</span>
                    </div>
                  </div>
                </div>

                {/* Footer in header_footer mode */}
                {(!charter.enabled || charter.layoutMode === 'header_footer') && (
                  <div className="mt-4 pt-2 border-t border-slate-200">
                    {charter.enabled && charter.footerImageUrl ? (
                      <img
                        src={charter.footerImageUrl}
                        alt="Pied de page charte"
                        className="w-full h-auto object-contain block"
                      />
                    ) : charter.enabled && charter.footerHtml ? (
                      <div
                        className="text-[8px]"
                        dangerouslySetInnerHTML={{ __html: charter.footerHtml }}
                      />
                    ) : activeEst?.footerText ? (
                      <div className="text-[7.5px] text-slate-500 whitespace-pre-line">
                        {activeEst.footerText}
                      </div>
                    ) : null}
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 text-[11px] text-slate-500 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                Aperçu mis à jour en temps réel
              </span>
              <span className="font-semibold text-slate-700">Format A4</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
