import React, { useState } from 'react';
import { 
  X, 
  Printer, 
  FileCheck, 
  ShieldCheck, 
  Copy, 
  Check,
  Palette
} from 'lucide-react';
import { ContractEmployeeData, ContractArticle, Establishment, BrandCharter } from '../../types';
import { 
  generateContractDocument, 
  getContractFileName, 
  getContractAsPlainText 
} from '../../utils/contractCompiler';
import { printContractDocument } from '../../utils/pdfGenerator';

interface ContractPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  employeeData: ContractEmployeeData;
  articles: ContractArticle[];
  selectedArticleIds: string[];
  contractNumber?: string;
  onSavedToHistory?: () => void;
  establishments?: Establishment[];
  brandCharter?: BrandCharter;
}

export const ContractPreviewModal: React.FC<ContractPreviewModalProps> = ({
  isOpen,
  onClose,
  employeeData,
  articles,
  selectedArticleIds,
  contractNumber = 'TABM-CONTRAT',
  onSavedToHistory,
  establishments,
  brandCharter,
}) => {
  const [copiedSuccess, setCopiedSuccess] = useState(false);

  if (!isOpen) return null;

  const matchedEst = establishments?.find((e) => e.id === employeeData.establishmentId);
  const charter = brandCharter || matchedEst?.brandCharter;
  const isCharterActive = Boolean(charter?.enabled);

  const fontFamily = (isCharterActive && charter?.fontFamily) || 'Verdana, Geneva, sans-serif';
  const fontSizePt = (isCharterActive && charter?.fontSizePt) || 10;
  const lineHeight = (isCharterActive && charter?.lineHeight) || 1.28;
  const primaryColor = (isCharterActive && charter?.primaryColor) || '#0f172a';
  const accentColor = (isCharterActive && charter?.accentColor) || '#cbd5e1';
  const textColor = (isCharterActive && charter?.textColor) || '#1e293b';
  const showSubtitle = isCharterActive ? (charter?.showContractSubtitle ?? true) : true;
  const isFullPageBg = Boolean(
    isCharterActive && charter?.layoutMode === 'full_page_background' && charter?.fullPageBackgroundUrl
  );

  const doc = generateContractDocument(employeeData, articles, selectedArticleIds);
  const pdfFilename = getContractFileName(employeeData.firstName, employeeData.lastName, 'pdf');

  const handleCopyText = async () => {
    try {
      const fullText = getContractAsPlainText(employeeData, articles, selectedArticleIds);
      await navigator.clipboard.writeText(fullText);
      setCopiedSuccess(true);
      setTimeout(() => setCopiedSuccess(false), 3000);
      if (onSavedToHistory) onSavedToHistory();
    } catch (err) {
      console.error('Erreur lors de la copie du texte :', err);
    }
  };

  const handlePrint = () => {
    printContractDocument(
      'contract-document-preview',
      `${employeeData.lastName.toUpperCase()}_${employeeData.firstName}_${doc.title}`,
      charter
    );
    if (onSavedToHistory) onSavedToHistory();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 backdrop-blur-xs p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-slate-100 w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-300 flex flex-col max-h-[96vh] overflow-hidden">
        {/* Top Control Bar */}
        <div className="px-4 sm:px-6 py-3 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
          <div className="flex items-center space-x-3">
            <div className="p-2 rounded-lg bg-blue-600/30 text-blue-400 border border-blue-500/30">
              <FileCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-sm text-white">Visualisation du Document Contractuel</span>
                <span className="text-xs bg-slate-800 text-slate-300 px-2 py-0.5 rounded border border-slate-700">
                  {contractNumber}
                </span>
                {isCharterActive && (
                  <span className="inline-flex items-center gap-1 text-[11px] bg-purple-500/20 text-purple-200 px-2 py-0.5 rounded border border-purple-400/30">
                    <Palette className="w-3 h-3" />
                    Charte active
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {employeeData.firstName} {employeeData.lastName.toUpperCase()} • {employeeData.jobTitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Bouton 1 : Copier le texte formaté pour Word */}
            <button
              onClick={handleCopyText}
              className={`inline-flex items-center px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition ${
                copiedSuccess
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Copier l'intégralité du texte formaté pour le coller directement dans Word ou un traitement de texte"
            >
              {copiedSuccess ? (
                <>
                  <Check className="w-3.5 h-3.5 mr-1.5 text-white" />
                  Copié pour Word !
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 mr-1.5 text-slate-300" />
                  Copier le texte (Word)
                </>
              )}
            </button>

            {/* Bouton 2 : Imprimer / Enregistrer en PDF (Format fidèle à la prévisualisation) */}
            <button
              onClick={handlePrint}
              className="inline-flex items-center px-4 py-1.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-500 text-white shadow-sm transition"
              title="Ouvre la boîte de dialogue pour imprimer ou 'Enregistrer au format PDF'. Format exact conforme à la prévisualisation."
            >
              <Printer className="w-4 h-4 mr-1.5" />
              Imprimer / Enregistrer en PDF
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition ml-1"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Info bar for PDF export */}
        <div className="px-4 sm:px-6 py-2 bg-blue-50 border-b border-blue-200 text-blue-900 text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="font-bold">💡 Impression & PDF :</span>
            <span>
              Dans la boîte d'impression, veillez à laisser <strong>décochée</strong> l'option{' '}
              <strong>« En-têtes et pieds de page »</strong> pour masquer l'URL du navigateur, puis sélectionnez{' '}
              <strong>« Enregistrer au format PDF »</strong>.
              {isFullPageBg ? ' (Le fond A4 de votre charte s’appliquera automatiquement sur chaque page.)' : ''}
            </span>
          </div>
        </div>

        {/* Scrollable Preview Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-300/80">
          <div className="max-w-4xl mx-auto w-full flex flex-col items-center">
            {/* Printable A4 Paper Container */}
            <div
              id="contract-document-preview"
              className="w-full max-w-3xl bg-white shadow-2xl rounded-sm border border-slate-300 h-auto block"
              style={{
                fontFamily,
                fontSize: `${fontSizePt}pt`,
                lineHeight,
                color: textColor,
                ...(isFullPageBg && charter?.fullPageBackgroundUrl
                  ? {
                      backgroundImage: `url(${charter.fullPageBackgroundUrl})`,
                      backgroundSize: '100% 1086px',
                      backgroundRepeat: 'repeat-y',
                      paddingTop: `${Math.round((charter.pageMarginTopMm ?? 38) * 3.2)}px`,
                      paddingBottom: `${Math.round((charter.pageMarginBottomMm ?? 26) * 3.2)}px`,
                      paddingLeft: `${Math.round((charter.pageMarginSideMm ?? 15) * 3.2)}px`,
                      paddingRight: `${Math.round((charter.pageMarginSideMm ?? 15) * 3.2)}px`,
                    }
                  : {
                      padding: '2.5rem 3rem',
                    }),
              }}
            >
              {/* Zone En-tête (en mode standard ou header_footer) */}
              {!isFullPageBg && (
                <div className="contract-header-zone">
                  {isCharterActive && charter?.headerImageUrl ? (
                    <div style={{ marginBottom: '0.75rem' }}>
                      <img
                        src={charter.headerImageUrl}
                        alt="En-tête entreprise"
                        style={{ width: '100%', height: 'auto', objectFit: 'contain', display: 'block' }}
                      />
                    </div>
                  ) : isCharterActive && charter?.headerHtml ? (
                    <div
                      style={{
                        borderBottom: `1px solid ${accentColor}`,
                        paddingBottom: '0.65rem',
                        marginBottom: '0.85rem',
                        fontFamily,
                      }}
                      dangerouslySetInnerHTML={{ __html: charter.headerHtml }}
                    />
                  ) : employeeData.establishmentLogoUrl ? (
                    <div
                      className="pb-3 mb-3 border-b border-slate-200 flex items-center justify-start"
                      style={{
                        borderBottom: '1px solid #e2e8f0',
                        paddingBottom: '0.65rem',
                        marginBottom: '0.75rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-start',
                      }}
                    >
                      <img
                        src={employeeData.establishmentLogoUrl}
                        alt="Logo"
                        className="max-h-12 max-w-[170px] object-contain rounded"
                        style={{ maxHeight: '48px', maxWidth: '170px', objectFit: 'contain' }}
                      />
                    </div>
                  ) : null}
                </div>
              )}

              {/* Corps principal du contrat */}
              <div className="contract-main-content">
                {/* Document Title */}
                <div
                  className="text-center my-3 py-1.5"
                  style={{
                    textAlign: 'center',
                    margin: '0.75rem 0',
                    padding: '0.45rem 0',
                    borderTop: `1px solid ${isCharterActive ? primaryColor : '#cbd5e1'}`,
                    borderBottom: `1px solid ${isCharterActive ? primaryColor : '#cbd5e1'}`,
                  }}
                >
                  <h1
                    className="font-bold tracking-wide uppercase"
                    style={{
                      fontFamily,
                      fontSize: `${fontSizePt + 1.5}pt`,
                      fontWeight: 'bold',
                      letterSpacing: '0.025em',
                      textTransform: 'uppercase',
                      color: primaryColor,
                      margin: 0,
                      lineHeight: 1.2,
                    }}
                  >
                    {doc.title}
                  </h1>
                  {showSubtitle && (
                    <p
                      className="mt-1"
                      style={{
                        fontFamily,
                        fontSize: `${Math.max(7.5, fontSizePt - 1.5)}pt`,
                        color: '#475569',
                        marginTop: '3px',
                        marginBottom: 0,
                        lineHeight: 1.2,
                      }}
                    >
                      Statut : {employeeData.status.toUpperCase()} • Métier : {employeeData.jobTitle} •{' '}
                      {employeeData.workTimeRegime === 'temps_partiel' ? 'Temps Partiel (TP)' : 'Temps Complet (TC)'}
                      {employeeData.weeklyHours ? ` (${employeeData.weeklyHours}h/sem)` : ''}
                    </p>
                  )}
                </div>

                {/* Parties - pas de saut de page après ce bloc */}
                <div
                  className="parties-block my-3 whitespace-pre-line text-left bg-slate-50 p-3 rounded border border-slate-200"
                  style={{
                    fontFamily,
                    fontSize: `${Math.max(8, fontSizePt - 0.5)}pt`,
                    backgroundColor: '#f8fafc',
                    border: `1px solid ${isCharterActive ? accentColor + '55' : '#e2e8f0'}`,
                    borderLeft: isCharterActive ? `3px solid ${primaryColor}` : '1px solid #e2e8f0',
                    borderRadius: '0.375rem',
                    padding: '0.65rem 0.85rem',
                    margin: '0.65rem 0',
                    whiteSpace: 'pre-line',
                    textAlign: 'left',
                    lineHeight: Math.max(1.15, lineHeight - 0.03),
                    color: textColor,
                    pageBreakAfter: 'avoid',
                    breakAfter: 'avoid',
                    pageBreakInside: 'avoid',
                    breakInside: 'avoid',
                  }}
                >
                  {doc.partiesHtml}
                </div>

                {/* Articles strictly numbered sequentially */}
                <div className="articles-container my-4" style={{ margin: '0.85rem 0' }}>
                  {doc.compiledArticles.map((art, index) => (
                    <div
                      key={art.id}
                      className="article-block text-left"
                      style={{
                        pageBreakInside: 'avoid',
                        breakInside: 'avoid',
                        marginTop: index === 0 ? '0.5rem' : '0',
                        marginBottom: '2.25rem',
                        textAlign: 'left',
                        fontFamily,
                        fontSize: `${fontSizePt}pt`,
                        lineHeight,
                        ...(index === 0 ? { pageBreakBefore: 'avoid', breakBefore: 'avoid' } : {}),
                      }}
                    >
                      <h3
                        className="font-bold uppercase border-b pb-1 mb-2 text-left"
                        style={{
                          fontFamily,
                          fontSize: `${fontSizePt}pt`,
                          fontWeight: 'bold',
                          textTransform: 'uppercase',
                          color: primaryColor,
                          borderBottom: `1px solid ${isCharterActive ? accentColor + '66' : '#e2e8f0'}`,
                          paddingBottom: '0.25rem',
                          marginBottom: '0.5rem',
                          textAlign: 'left',
                          pageBreakAfter: 'avoid',
                          breakAfter: 'avoid',
                        }}
                      >
                        {art.title}
                      </h3>
                      <div
                        className="whitespace-pre-wrap text-left"
                        style={{
                          fontFamily,
                          fontSize: `${fontSizePt}pt`,
                          whiteSpace: 'pre-wrap',
                          textAlign: 'left',
                          lineHeight,
                          color: textColor,
                        }}
                      >
                        {art.text}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer Signatures */}
                <div
                  className="signatures-block mt-10 pt-5"
                  style={{
                    fontFamily,
                    fontSize: `${Math.max(8, fontSizePt - 0.5)}pt`,
                    marginTop: '2rem',
                    paddingTop: '1.25rem',
                    borderTop: `2px solid ${primaryColor}`,
                    pageBreakInside: 'avoid',
                    breakInside: 'avoid',
                  }}
                >
                  <div
                    className="whitespace-pre-line mb-4 text-left text-slate-700"
                    style={{
                      fontFamily,
                      fontSize: `${Math.max(8, fontSizePt - 1)}pt`,
                      whiteSpace: 'pre-line',
                      marginBottom: '1rem',
                      textAlign: 'left',
                      color: textColor,
                      lineHeight: 1.25,
                    }}
                  >
                    Fait à {employeeData.companyCity || 'Lyon'}, le {new Date().toLocaleDateString('fr-FR')}, en deux exemplaires originaux.
                    <br />
                    <em style={{ fontFamily, fontSize: '8pt', color: '#64748b', fontStyle: 'italic' }}>
                      (Faire précéder chaque signature de la mention manuscrite « Bon pour accord, lu et approuvé »)
                    </em>
                  </div>

                  <div
                    className="signature-grid flex flex-row gap-6 pt-1 pb-4"
                    style={{ display: 'flex', flexDirection: 'row', gap: '1.5rem', paddingTop: '0.25rem', paddingBottom: '1rem' }}
                  >
                    {/* Cadre signature employeur */}
                    <div
                      className="signature-box border-2 border-slate-400 bg-slate-50/50 rounded-lg p-4 flex flex-col justify-between"
                      style={{
                        flex: '1 1 0%',
                        border: `2px solid ${isCharterActive ? accentColor : '#94a3b8'}`,
                        backgroundColor: '#f8fafc',
                        borderRadius: '0.5rem',
                        padding: '1rem',
                        minHeight: '9.5rem',
                        height: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        boxSizing: 'border-box',
                      }}
                    >
                      <div>
                        <span
                          className="font-bold uppercase block"
                          style={{
                            fontFamily,
                            fontWeight: 'bold',
                            fontSize: '9pt',
                            textTransform: 'uppercase',
                            color: primaryColor,
                            display: 'block',
                          }}
                        >
                          Pour la Société {employeeData.companyName}
                        </span>
                        <span
                          className="text-slate-600 block mt-1"
                          style={{ fontFamily, fontSize: '8.5pt', color: '#475569', display: 'block', marginTop: '2px' }}
                        >
                          {employeeData.companyRepresentative} ({employeeData.representativeRole})
                        </span>
                      </div>
                      <div
                        className="text-slate-400 italic border-t border-dashed border-slate-300 pt-1.5"
                        style={{
                          fontFamily,
                          fontSize: '8pt',
                          color: '#94a3b8',
                          fontStyle: 'italic',
                          borderTop: '1px dashed #cbd5e1',
                          paddingTop: '0.35rem',
                        }}
                      >
                        Date, mention manuscrite et signature autorisée :
                      </div>
                    </div>

                    {/* Cadre signature salarié */}
                    <div
                      className="signature-box border-2 border-slate-400 bg-slate-50/50 rounded-lg p-4 flex flex-col justify-between"
                      style={{
                        flex: '1 1 0%',
                        border: `2px solid ${isCharterActive ? accentColor : '#94a3b8'}`,
                        backgroundColor: '#f8fafc',
                        borderRadius: '0.5rem',
                        padding: '1rem',
                        minHeight: '9.5rem',
                        height: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        boxSizing: 'border-box',
                      }}
                    >
                      <div>
                        <span
                          className="font-bold uppercase block"
                          style={{
                            fontFamily,
                            fontWeight: 'bold',
                            fontSize: '9pt',
                            textTransform: 'uppercase',
                            color: primaryColor,
                            display: 'block',
                          }}
                        >
                          Le Salarié
                        </span>
                        <span
                          className="text-slate-600 block mt-1"
                          style={{ fontFamily, fontSize: '8.5pt', color: '#475569', display: 'block', marginTop: '2px' }}
                        >
                          {employeeData.civility} {employeeData.firstName} {employeeData.lastName.toUpperCase()}
                        </span>
                      </div>
                      <div
                        className="text-slate-400 italic border-t border-dashed border-slate-300 pt-1.5"
                        style={{
                          fontFamily,
                          fontSize: '8pt',
                          color: '#94a3b8',
                          fontStyle: 'italic',
                          borderTop: '1px dashed #cbd5e1',
                          paddingTop: '0.35rem',
                        }}
                      >
                        Date, mention manuscrite et signature :
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Zone Pied de page (en mode standard ou header_footer) */}
              {!isFullPageBg && (
                <div className="contract-footer-zone">
                  {isCharterActive && charter?.footerImageUrl ? (
                    <div style={{ marginTop: '1.25rem' }}>
                      <img
                        src={charter.footerImageUrl}
                        alt="Pied de page entreprise"
                        style={{ width: '100%', height: 'auto', objectFit: 'contain', display: 'block' }}
                      />
                    </div>
                  ) : isCharterActive && charter?.footerHtml ? (
                    <div
                      className="contract-footer-note"
                      style={{
                        marginTop: '1.5rem',
                        paddingTop: '0.65rem',
                        borderTop: `1px solid ${accentColor}`,
                        fontFamily,
                        fontSize: '8pt',
                      }}
                      dangerouslySetInnerHTML={{ __html: charter.footerHtml }}
                    />
                  ) : employeeData.establishmentFooterText ? (
                    <div
                      className="contract-footer-note mt-8 pt-3 border-t border-slate-300 text-left text-slate-500 whitespace-pre-line"
                      style={{
                        marginTop: '2rem',
                        paddingTop: '0.75rem',
                        borderTop: '1px solid #cbd5e1',
                        textAlign: 'left',
                        fontFamily,
                        fontSize: '7.5pt',
                        color: '#64748b',
                        lineHeight: 1.25,
                        whiteSpace: 'pre-line',
                        pageBreakInside: 'avoid',
                        breakInside: 'avoid',
                        display: 'block',
                        position: 'static',
                      }}
                    >
                      {employeeData.establishmentFooterText}
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="px-6 py-3 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-blue-600" />
            <span>
              Nom suggéré du document : <strong className="text-slate-800">{pdfFilename}</strong>
            </span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-lg font-bold text-xs transition"
          >
            Fermer l'aperçu
          </button>
        </div>
      </div>
    </div>
  );
};
