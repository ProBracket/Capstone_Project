import { supabaseAI } from "@/lib/supabase-ai";

export async function deleteAIProfile(childId: string) {
  return await supabaseAI
    .from("ai_profiles")
    .delete()
    .eq("child_id", childId)
    .select();
}

export async function createAIProfile(
  childId: string,
  childName: string,
  mathLevel: number,
  scienceLevel: number,
  literatureLevel: number
) {
  return await supabaseAI
    .from("ai_profiles")
    .upsert({
      child_id: childId,
      child_name: childName,
      math_level: mathLevel,
      science_level: scienceLevel,
      literature_level: literatureLevel,
    });
}

export async function getAIProfile(
  childId: string
) {
  return await supabaseAI
    .from("ai_profiles")
    .select("*")
    .eq("child_id", childId)
    .single();
}
/** Sets one subject's level (after a passed level-up test).
 * .select() returns the changed row, so an empty result means nothing was
 * saved (e.g. a security rule blocked it), even though there's no error.
 */
export async function setSubjectLevel(
  childId: string,
  subject: "math" | "science" | "literature",
  level: number
) {
  return await supabaseAI
    .from("ai_profiles")
    .update({ [`${subject}_level`]: level })
    .eq("child_id", childId)
    .select();
}
