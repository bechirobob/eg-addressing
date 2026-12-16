/** A hatched fill in `color`, outlined, for the part of a bar that is a difference or a shortfall. */
export const hatchStyle = (color: string) => ({
  backgroundImage: `repeating-linear-gradient(-45deg, ${color} 0 1.5px, transparent 1.5px 4.5px)`,
  boxShadow: `inset 0 0 0 1px ${color}`,
});
