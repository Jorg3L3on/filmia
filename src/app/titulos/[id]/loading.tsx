import { FichaBodySkeleton } from "@/components/PageSkeletons";

/** The skeleton keeps the photo's final height, so nothing jumps when the ficha arrives (FIL-I91-1). */
export default function TitleLoading() {
  return <FichaBodySkeleton />;
}
