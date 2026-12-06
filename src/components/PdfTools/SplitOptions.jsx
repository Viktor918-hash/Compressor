import { useId } from "react";
import { useTranslation } from "react-i18next";
import "../PhotoToPdf/PdfOptions.css";

/** Режим розділення PDF і діапазони сторінок (round 48). */
const SplitOptions = ({ mode, ranges, onModeChange, onRangesChange, invalid }) => {
  const { t } = useTranslation();
  const uid = useId();
  const rangesId = `${uid}-ranges`;

  return (
    <fieldset className="pdf-options">
      <legend className="pdf-options__title">{t("splitPdf.options.title")}</legend>

      <div className="pdf-options__row" role="radiogroup" aria-label={t("splitPdf.options.mode")}>
        {[
          { id: "ranges", label: t("splitPdf.options.modeRanges") },
          { id: "extract", label: t("splitPdf.options.modeExtract") },
          { id: "each", label: t("splitPdf.options.modeEach") },
        ].map(({ id, label }) => (
          <label key={id} className="pdf-options__radio">
            <input
              type="radio"
              className="visually-hidden"
              name={`${uid}-mode`}
              value={id}
              checked={mode === id}
              onChange={() => onModeChange(id)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>

      {mode !== "each" && (
        <div className="pdf-options__row">
          <label className="pdf-options__label" htmlFor={rangesId}>
            {t("splitPdf.options.pages")}
          </label>
          <input
            id={rangesId}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            className="pdf-options__input"
            value={ranges}
            placeholder="1-3, 5, 8-"
            aria-invalid={invalid || undefined}
            onChange={(e) => onRangesChange(e.target.value)}
          />
        </div>
      )}

      <p className="pdf-options__hint">
        {mode === "each"
          ? t("splitPdf.options.hintEach")
          : mode === "extract"
          ? t("splitPdf.options.hintExtract")
          : t("splitPdf.options.hintRanges")}
      </p>
    </fieldset>
  );
};

export default SplitOptions;
