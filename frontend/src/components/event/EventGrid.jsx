function EventGrid({ children, columns = "three" }) {
  const variants = {
    three: "grid gap-6 md:grid-cols-2 xl:grid-cols-3",
    four: "grid gap-6 md:grid-cols-2 xl:grid-cols-4",
  };

  return <div className={variants[columns] || variants.three}>{children}</div>;
}

export default EventGrid;
