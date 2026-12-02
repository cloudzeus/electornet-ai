import { HomeZones } from "../home/HomeZones";

export const dynamic = "force-dynamic";
export const metadata = { title: "Καμπάνιες κατασκευαστών" };

/** «Τρέχουν τώρα · Καμπάνιες κατασκευαστών» της αρχικής: ο editor της αρχικής ανοιχτός σε αυτή την ενότητα (ίδιο πρόχειρο & δημοσίευση). */
export default function CampaignsPage() {
  return <HomeZones focus="sec:campaigns" />;
}
