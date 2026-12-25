import ApproveStatusBadge from "./ApproveStatusBadge";
import { METADATA_VALUE_CLS, METADATA_VALUE_DEFAULT_CLS } from "./MetadataField";

export default function SavedViewFilterValueLabel({
  visual = null,
  label = "",
  fallbackClassName = METADATA_VALUE_DEFAULT_CLS,
}) {
  if (visual?.badge === "approve_status") {
    return <ApproveStatusBadge status={visual.value} />;
  }
  const Icon = visual?.icon ?? null;
  return (
    <span className="flex min-w-0 items-center gap-1.5">
      {Icon ? (
        <Icon
          className={`h-3.5 w-3.5 shrink-0 ${visual?.iconClass || ""}`}
          aria-hidden
          strokeWidth={2}
        />
      ) : null}
      <span className={`${METADATA_VALUE_CLS} ${visual?.labelClass || fallbackClassName}`.trim()}>
        {label}
      </span>
    </span>
  );
}
