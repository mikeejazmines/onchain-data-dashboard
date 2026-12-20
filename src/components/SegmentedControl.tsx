"use client";

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  ariaLabel: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex items-center rounded-[5px] border border-[#dce1e8] bg-[#eef1f5] p-[2px]"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(opt.value)}
            className={`cursor-pointer rounded-[4px] px-2.5 py-1 text-[13px] font-medium transition-colors duration-150 ${
              active
                ? "bg-white text-[#11161d] shadow-[0_1px_2px_rgba(17,22,29,0.06)]"
                : "text-[#4a5565] hover:text-[#11161d]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
