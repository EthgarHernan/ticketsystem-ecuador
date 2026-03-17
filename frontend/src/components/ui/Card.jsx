function cn(...classes) {
  return classes.filter(Boolean).join(" ");
}

function Card({ children, className = "", dark = false, variant }) {
  const resolvedVariant = variant || (dark ? "bordered" : "default");

  const variants = {
    default: "border border-borderSoft bg-white shadow-soft",
    bordered: "border border-white/10 bg-bgCardDark text-textLight",
    elevated: "border border-borderSoft bg-white shadow-ticket",
  };

  return <div className={cn("overflow-hidden rounded-[22px]", variants[resolvedVariant] || variants.default, className)}>{children}</div>;
}

export default Card;
