/**
 * Dot between two facts on one line. Overpass draws its middle dot off-centre, so the dot is a
 * drawn circle sitting on the x-height middle; screen readers hear a comma instead.
 */
export function Sep({ className = "" }: { className?: string }) {
  return (
    <>
      <span aria-hidden="true" className={`mx-[0.45em] inline-block size-[0.18em] min-h-[3px] min-w-[3px] rounded-full bg-current align-middle ${className}`} />
      <span className="sr-only">, </span>
    </>
  );
}
