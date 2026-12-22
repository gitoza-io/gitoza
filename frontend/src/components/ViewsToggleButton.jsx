import { ArrowLeft, Star } from "lucide-react";
import Tooltip from "./Tooltip";
import { TOOLBAR_BTN_BASE, TOOLBAR_BTN_SELECTED } from "../constants/toolbarStyles";

export default function ViewsToggleButton({ isOpen, onClick }) {
  return (
    <Tooltip label={isOpen ? "Back to tree" : "Team filters"} placement="bottom">
      <button
        type="button"
        onClick={onClick}
        className={`${TOOLBAR_BTN_BASE} ${isOpen ? TOOLBAR_BTN_SELECTED : ""}`}
        aria-label={isOpen ? "Back to tree" : "Team filters"}
      >
        {isOpen ? <ArrowLeft className="h-4 w-4" /> : <Star className="h-4 w-4" />}
      </button>
    </Tooltip>
  );
}
