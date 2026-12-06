import { useId } from "react";

/** Група чипів-перемикачів (як бітрейт у «Відео в MP3»). */
const ChipGroup = ({ label, values, value, onChange, format = (v) => v }) => {
  const id = useId();
  return (
    <div className="gif-tool-group" role="group" aria-labelledby={id}>
      <span className="video-tool-option__label" id={id}>
        {label}
      </span>
      <div className="video-tool-option__chips">
        {values.map((v) => (
          <button
            key={v}
            type="button"
            className={`video-tool-chip${value === v ? " video-tool-chip--active" : ""}`}
            aria-pressed={value === v}
            onClick={() => onChange(v)}
          >
            {format(v)}
          </button>
        ))}
      </div>
    </div>
  );
};

export default ChipGroup;
