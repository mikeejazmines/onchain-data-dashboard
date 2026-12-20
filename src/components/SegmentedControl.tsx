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
      className="inline-flex items-center rounded-[4px] border border-[#d6d0c4] bg-[#ebe7de] p-[2px]"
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
            className={`cursor-pointer rounded-[3px] px-2.5 py-1 text-[13px] font-medium transition-colors duration-150 ${
              active
                ? "bg-[#111722] text-white"
                : "text-[#485262] hover:text-[#141923]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
