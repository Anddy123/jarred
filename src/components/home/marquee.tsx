import { Fragment } from "react";

const items = [
  "Strength",
  "Fat loss",
  "Mobility",
  "Sport performance",
  "5 AM sessions — beat the heat",
];

function MarqueeCopy({ hidden }: { hidden?: boolean }) {
  return (
    <div aria-hidden={hidden} className="flex gap-[36px] pr-[36px]">
      {items.map((item) => (
        <Fragment key={item}>
          <span>{item}</span>
          <span aria-hidden="true">/</span>
        </Fragment>
      ))}
    </div>
  );
}

export function Marquee() {
  return (
    <div className="overflow-hidden bg-accent text-bg">
      <div className="marquee py-[18px] type-display text-[26px] font-extrabold whitespace-nowrap">
        <MarqueeCopy />
        <MarqueeCopy hidden />
      </div>
    </div>
  );
}
