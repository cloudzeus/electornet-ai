// προσωρινό: γέμισμα Euronics Wellness — κατηγορίες & άρθρα Blog + σύνδεση θεματικών/βιτρίνας στο wellness.config
import { PrismaClient, type Prisma } from "@prisma/client";
const db = new PrismaClient();

// --- Tiptap helpers ---
type Node = Record<string, unknown>;
const t = (text: string): Node => ({ type: "text", text });
const p = (...c: (Node | string)[]): Node => ({ type: "paragraph", content: c.map((x) => (typeof x === "string" ? t(x) : x)) });
const b = (text: string): Node => ({ type: "text", text, marks: [{ type: "bold" }] });
const h2 = (text: string): Node => ({ type: "heading", attrs: { level: 2 }, content: [t(text)] });
const h3 = (text: string): Node => ({ type: "heading", attrs: { level: 3 }, content: [t(text)] });
const li = (...c: (Node | string)[]): Node => ({ type: "listItem", content: [p(...c)] });
const ul = (...items: Node[]): Node => ({ type: "bulletList", content: items });
const ol = (...items: Node[]): Node => ({ type: "orderedList", content: items });
const doc = (...c: Node[]): Node => ({ type: "doc", content: c });

let n = 0;
const bid = () => `wl-${++n}`;
const text = (d: Node) => ({ id: bid(), type: "text", doc: d });
const productsBlock = (title: string, ids: string[]) => ({ id: bid(), type: "products", title, productIds: ids });
const quote = (q: string) => ({ id: bid(), type: "quote", text: q });
const header = (src: string, alt: string) => ({ kind: "photo", images: [{ src, alt }] });

async function findProduct(titlePart: string): Promise<{ id: string; title: string } | null> {
  const r = await db.product.findFirst({ where: { active: true, title: { contains: titlePart, mode: "insensitive" } }, select: { id: true, title: true } });
  if (!r) console.warn("⚠ δεν βρέθηκε προϊόν:", titlePart);
  return r;
}

async function main() {
  // 1. Κατηγορίες Blog
  const eyexia = await db.blogCategory.upsert({ where: { slug: "eyexia" }, update: {}, create: { slug: "eyexia", name: "Ευεξία", description: "Κίνηση, ύπνος και καθημερινές συνήθειες — με τη βοήθεια της τεχνολογίας.", visible: true, sortNo: 50 } });
  const syntages = await db.blogCategory.upsert({ where: { slug: "syntages" }, update: {}, create: { slug: "syntages", name: "Συνταγές", description: "Γρήγορες, υγιεινές συνταγές με τις συσκευές της κουζίνας σου.", visible: true, sortNo: 51 } });

  const author = await db.blogAuthor.findUnique({ where: { slug: "omada-euronics" } });
  if (!author) throw new Error("λείπει ο συγγραφέας omada-euronics");

  // 2. Προϊόντα
  const ids = {
    airfryer: "cmuawtwqm0su2d4r2ugsff0h0", // TEFAL EY5058 Easy Fry
    blender: "cmuawu6oz10jhd4r2qka8mlr2", // PHILIPS HR3760/10
    padR1: "cmuawuapo14wed4r25p225why", // KINGSMITH WalkingPad R1 Pro
    padX21: "cmuawu6ou1089d4r2azukvyuu", // KINGSMITH X21
    scale: "cmuawsc1m01ssd4r2cdenm2rp", // TEFAL BM7100 ζυγαριά
    watch: "cmuawu6ou107ad4r2of7ibodv", // SAMSUNG Galaxy Watch Ultra
    purifier: "cmuawspiu06z4d4r212ppddap", // INVENTOR QLT-700
  };
  const found = await db.product.findMany({ where: { id: { in: Object.values(ids) } }, select: { id: true, title: true } });
  for (const [k, v] of Object.entries(ids)) if (!found.some((f) => f.id === v)) throw new Error(`άγνωστο id για ${k}: ${v}`);
  const nutribullet = await findProduct("NUTRIBULLET");
  const hoover = await findProduct("HHP50CAH");

  // 3. Άρθρα
  const posts: { slug: string; title: string; excerpt: string; template: string; cover: string; categoryId: string; minutes: number; publishAt: Date; header: unknown; body: unknown[] }[] = [
    {
      slug: "tragana-laxanika-air-fryer-18-lepta",
      title: "Τραγανά λαχανικά στο air fryer σε 18 λεπτά, με 1 κουταλιά λάδι",
      excerpt: "Η πιο εύκολη συνταγή για να φας περισσότερα λαχανικά: τραγανά απ' έξω, ζουμερά μέσα, σχεδόν χωρίς λάδι.",
      template: "magazine", cover: "/wellness/recipe.jpg", categoryId: syntages.id, minutes: 4,
      publishAt: new Date("2026-12-05T09:00:00Z"),
      header: header("/wellness/recipe.jpg", "Λαχανικά στο air fryer"),
      body: [
        text(doc(
          p("Το air fryer κάνει τα λαχανικά αυτό που δεν καταφέρνει ο φούρνος σε 18 λεπτά: τραγανή κρούστα χωρίς τηγάνισμα. Μία κουταλιά ελαιόλαδο φτάνει για ένα ολόκληρο ταψάκι — περίπου 120 θερμίδες λιγότερες από το τηγάνι."),
          h2("Υλικά (για 2)"),
          ul(li("1 κολοκύθι σε μπαστουνάκια"), li("1 πιπεριά σε λωρίδες"), li("1 μικρό μπρόκολο σε μπουκετάκια"), li("1 κ.σ. ελαιόλαδο, αλάτι, πάπρικα, ρίγανη")),
          h2("Εκτέλεση"),
          ol(
            li("Ανακάτεψε τα λαχανικά με το λάδι και τα μπαχαρικά σε ένα μπολ."),
            li("Άπλωσέ τα στο καλάθι σε μία στρώση — μη γεμίζεις το καλάθι, αλλιώς αχνίζουν αντί να ροδίζουν."),
            li("Ψήσε στους 190 °C για 18 λεπτά, ανακινώντας το καλάθι στη μέση."),
          ),
          h3("Μικρά μυστικά"),
          ul(
            li(b("Στέγνωσε"), t(" τα λαχανικά πριν τα λαδώσεις — η υγρασία είναι ο εχθρός της κρούστας.")),
            li(b("Μην ανοίγεις"), t(" συνέχεια το συρτάρι· κάθε άνοιγμα ρίχνει τη θερμοκρασία.")),
            li(t("Ό,τι περισσέψει γίνεται "), b("γέμιση για wrap"), t(" την επόμενη μέρα.")),
          ),
        )),
        productsBlock("Θα το φτιάξεις με", [ids.airfryer]),
        quote("Τα λαχανικά που τρως είναι αυτά που σου αρέσει να τρως — κάνε τα τραγανά."),
      ],
    },
    {
      slug: "proina-me-proteini-xoris-skepsi",
      title: "Πρωινά με περισσότερη πρωτεΐνη, χωρίς πολλή σκέψη",
      excerpt: "Τρία πρωινά των 5 λεπτών με 20+ γρ. πρωτεΐνη το καθένα — και γιατί η πρωτεΐνη το πρωί κόβει το τσιμπολόγημα.",
      template: "magazine", cover: "/wellness/food.jpg", categoryId: syntages.id, minutes: 5,
      publishAt: new Date("2026-12-03T09:00:00Z"),
      header: header("/wellness/food.jpg", "Πρωινό με φρούτα και γιαούρτι"),
      body: [
        text(doc(
          p("Ένα πρωινό με αρκετή πρωτεΐνη κρατά το αίσθημα κορεσμού μέχρι το μεσημέρι και μειώνει το τσιμπολόγημα. Στόχος: 20–30 γραμμάρια. Να τρεις εκδοχές που θέλουν λιγότερο από 5 λεπτά."),
          h2("1. Smoothie «δεν προλαβαίνω»"),
          p("Στο μπλέντερ: 1 μπανάνα, 250 ml γάλα, 2 κ.σ. γιαούρτι στραγγιστό, 1 κ.σ. φυστικοβούτυρο, βρώμη. 60 δευτερόλεπτα — περίπου 25 γρ. πρωτεΐνη σε ποτήρι που πίνεις στον δρόμο."),
          h2("2. Γιαούρτι-μπολ"),
          p("200 γρ. στραγγιστό γιαούρτι, μια χούφτα ξηρούς καρπούς, φρούτα εποχής και μέλι. Καμία μαγειρική, 22 γρ. πρωτεΐνη."),
          h2("3. Ομελέτα 2 αυγών με τυρί"),
          p("Δύο αυγά, λίγο τυρί, ό,τι λαχανικό έχει μείνει στο ψυγείο. Σε αντικολλητικό τηγάνι θέλει 4 λεπτά και δίνει 20 γρ. πρωτεΐνη."),
          h3("Συμβουλές"),
          ul(
            li("Ετοίμασε τα υλικά του smoothie από το βράδυ σε ένα βάζο στο ψυγείο."),
            li("Η βρώμη «δένει» το smoothie και κρατά σταθερή την ενέργεια ως το μεσημέρι."),
            li("Αν προπονείσαι το πρωί, φάε το πρωινό μέσα στη 1 ώρα μετά."),
          ),
        )),
        productsBlock("Οι βοηθοί του πρωινού", [ids.blender, ...(nutribullet ? [nutribullet.id] : [])]),
      ],
    },
    {
      slug: "walking-pad-sosti-stasi-rythmos",
      title: "Σωστή στάση και ρυθμός στο walking pad: οδηγός για αρχάριους",
      excerpt: "Πόσο γρήγορα, πόση ώρα και με τι στάση περπατάς σε walking pad — για να μετράει πραγματικά η κίνηση της ημέρας.",
      template: "sidebar", cover: "/wellness/fitness.jpg", categoryId: eyexia.id, minutes: 6,
      publishAt: new Date("2026-12-01T09:00:00Z"),
      header: header("/wellness/fitness.jpg", "Περπάτημα σε walking pad στο σπίτι"),
      body: [
        text(doc(
          p("Το walking pad λύνει το βασικό πρόβλημα της γυμναστικής στο σπίτι: δεν θέλει χώρο ούτε «διάθεση». 30 λεπτά χαλαρό περπάτημα όσο βλέπεις μια σειρά είναι περίπου 3.000 βήματα που αλλιώς δεν θα γίνονταν."),
          h2("Η σωστή στάση σε 4 σημεία"),
          ul(
            li(b("Βλέμμα μπροστά"), t(", όχι στα πόδια — το κινητό ψηλά, στο ύψος του στήθους.")),
            li(b("Ώμοι χαλαροί"), t(" και χέρια που αιωρούνται φυσικά, όχι κολλημένα στο σώμα.")),
            li(b("Μικρά βήματα"), t(" στο κέντρο του διαδρόμου, όχι δρασκελιές.")),
            li(b("Κορμός όρθιος"), t(" — αν γέρνεις μπροστά, χαμήλωσε ταχύτητα.")),
          ),
          h2("Ρυθμός για κάθε στόχο"),
          ul(
            li(t("Ζέσταμα και δουλειά στο γραφείο: "), b("2,5–3,5 χλμ./ώρα"), t(".")),
            li(t("Καθημερινή κίνηση και καύσεις: "), b("4–5 χλμ./ώρα"), t(" — πρέπει να μπορείς να μιλάς αλλά όχι να τραγουδάς.")),
            li(t("Πιο έντονο: "), b("5,5–6 χλμ./ώρα"), t(" σε διαστήματα των 3 λεπτών.")),
          ),
          h3("Πρόγραμμα πρώτης εβδομάδας"),
          ol(
            li("Μέρες 1–2: 15 λεπτά στα 3 χλμ./ώρα."),
            li("Μέρες 3–4: 20 λεπτά στα 4 χλμ./ώρα."),
            li("Μέρες 5–7: 30 λεπτά, με 2×3 λεπτά στα 5 χλμ./ώρα."),
          ),
          p("Σημείωσε βάρος και μέση μία φορά την εβδομάδα στο My Wellness — η τάση 4 εβδομάδων λέει την αλήθεια, όχι η ζυγαριά της Δευτέρας."),
        )),
        productsBlock("Για περπάτημα στο σπίτι", [ids.padR1, ids.padX21]),
      ],
    },
    {
      slug: "exypni-zygaria-ti-metraei-sta-alithia",
      title: "Έξυπνη ζυγαριά: τι μετράει στα αλήθεια και τι όχι",
      excerpt: "Λίπος, μυϊκή μάζα, νερό: πόσο να εμπιστεύεσαι τους αριθμούς της έξυπνης ζυγαριάς και πώς να ζυγίζεσαι σωστά.",
      template: "sidebar", cover: "/wellness/scale.jpg", categoryId: eyexia.id, minutes: 5,
      publishAt: new Date("2026-11-29T09:00:00Z"),
      header: header("/wellness/scale.jpg", "Έξυπνη ζυγαριά σε μπάνιο"),
      body: [
        text(doc(
          p("Οι έξυπνες ζυγαριές μετρούν το βάρος με ακρίβεια γραμμαρίων. Για λίπος, μυϊκή μάζα και νερό χρησιμοποιούν βιοηλεκτρική εμπέδηση: ένα αδύναμο ρεύμα που ταξιδεύει διαφορετικά μέσα από μυς και λίπος. Είναι εκτίμηση — χρήσιμη, αρκεί να ξέρεις πώς να τη διαβάζεις."),
          h2("Τι να εμπιστεύεσαι"),
          ul(
            li(b("Την τάση"), t(": αν το λίπος «κατεβαίνει» επί 4 εβδομάδες, κατεβαίνει στα αλήθεια.")),
            li(b("Το βάρος"), t(" — πάντα αξιόπιστο.")),
            li(b("Τη σύγκριση με τον εαυτό σου"), t(", ποτέ με τους πίνακες του διαδικτύου ή με άλλη ζυγαριά.")),
          ),
          h2("Τι να αγνοείς"),
          ul(
            li("Τη μέτρηση μετά από προπόνηση, σάουνα ή αλμυρό φαγητό — το νερό αλλάζει τα πάντα."),
            li("Τις διαφορές ημέρας με ημέρα· ±1 κιλό είναι θόρυβος, όχι πρόοδος ή αποτυχία."),
            li("Τη «μεταβολική ηλικία» — είναι marketing, όχι μέτρηση."),
          ),
          h3("Πώς να ζυγίζεσαι σωστά"),
          ol(
            li("Ίδια ώρα, ιδανικά το πρωί μετά την τουαλέτα, πριν το πρωινό."),
            li("Γυμνά πόδια στα ηλεκτρόδια, σκληρό πάτωμα — όχι χαλί."),
            li("Κράτα μία μέτρηση την εβδομάδα στο My Wellness και κοίτα το γράφημα, όχι τον σημερινό αριθμό."),
          ),
        )),
        productsBlock("Μέτρησε την πρόοδο", [ids.scale, ids.watch]),
        quote("Η ζυγαριά δείχνει έναν αριθμό. Η τάση τεσσάρων εβδομάδων δείχνει την πρόοδο."),
      ],
    },
    {
      slug: "vradini-routina-kalyteros-ypnos",
      title: "Βραδινή ρουτίνα για καλύτερο ύπνο: αέρας, φως και 30 λεπτά ησυχίας",
      excerpt: "Μικρές αλλαγές στο υπνοδωμάτιο — καθαρός αέρας, σωστή θερμοκρασία, λιγότερο μπλε φως — που βελτιώνουν αισθητά τον ύπνο.",
      template: "sidebar", cover: "/wellness/relax.jpg", categoryId: eyexia.id, minutes: 5,
      publishAt: new Date("2026-11-27T09:00:00Z"),
      header: header("/wellness/relax.jpg", "Χαλαρό βραδινό δωμάτιο"),
      body: [
        text(doc(
          p("Ο καλός ύπνος δεν ξεκινά όταν ξαπλώνεις — ξεκινά μία ώρα πριν. Τρεις παράγοντες κάνουν τη μεγαλύτερη διαφορά: ο αέρας, η θερμοκρασία και το φως."),
          h2("Ο αέρας του δωματίου"),
          p("Σκόνη, γύρη και ξηρός αέρας προκαλούν μπουκωμένη μύτη και διακοπτόμενο ύπνο. Ένας καθαριστής αέρα σε λειτουργία νύχτας δουλεύει αθόρυβα (κάτω από 30 dB) και κρατά το δωμάτιο καθαρό όσο κοιμάσαι — βοηθά ιδιαίτερα όσους έχουν αλλεργίες."),
          h2("Θερμοκρασία"),
          p("Το σώμα κοιμάται καλύτερα σε δροσερό δωμάτιο: 18–20 °C. Ένα ζεστό ντους πριν τον ύπνο βοηθά παράδοξα — η πτώση της θερμοκρασίας μετά το ντους σηματοδοτεί στον οργανισμό ότι ήρθε η ώρα."),
          h2("Φως και οθόνες"),
          ul(
            li("Μισή ώρα πριν τον ύπνο, χαμήλωσε τα φώτα και άφησε το κινητό εκτός κρεβατιού."),
            li("Αν φοράς smartwatch, δες το σκορ ύπνου το πρωί — όχι το βράδυ."),
            li("Κράτα σταθερή ώρα αφύπνισης, και τα Σαββατοκύριακα· ρυθμίζει το ρολόι του οργανισμού καλύτερα από οτιδήποτε άλλο."),
          ),
          h3("Η ρουτίνα των 30 λεπτών"),
          ol(
            li("Φώτα χαμηλά, κινητό στη φόρτιση μακριά από το κρεβάτι."),
            li("Ζεστό ντους 10 λεπτών."),
            li("Καθαριστής αέρα σε νυχτερινή λειτουργία, 19 °C αν γίνεται."),
            li("Κάτι χωρίς οθόνη: βιβλίο, μουσική, διατάσεις."),
          ),
        )),
        productsBlock("Για πιο ήσυχο βράδυ", [ids.purifier, ...(hoover ? [hoover.id] : [])]),
      ],
    },
  ];

  for (const post of posts) {
    const data = {
      title: post.title, excerpt: post.excerpt, template: post.template, cover: post.cover,
      categoryId: post.categoryId, authorId: author.id, minutes: post.minutes,
      header: post.header as Prisma.InputJsonValue, body: post.body as Prisma.InputJsonValue[],
      status: "published", publishAt: post.publishAt,
    };
    await db.blogPost.upsert({ where: { slug: post.slug }, update: data, create: { slug: post.slug, ...data } });
    console.log("✓ άρθρο:", post.slug);
  }

  // 4. wellness.config: θεματικές + βιτρίνα + υπολογιστές
  const cms = await db.cmsDocument.findFirst({ where: { collection: "wellness.config", key: "wellness" } });
  if (!cms) throw new Error("λείπει το wellness.config");
  const d = cms.data as Record<string, unknown>;
  const themes = (d.themes as { title: string; href: string }[]).map((th) => ({
    ...th,
    href:
      th.title.includes("διατροφή") ? "/k/oikiakos-exoplismos/syskeyes-mageirikis" :
      th.title.includes("Γυμναστική") ? "/k/prosopiki-frontida/ygeia-eyexia/organa-gymnastikis" :
      th.title.includes("Smart") ? "/k/prosopiki-frontida/ygeia-eyexia" :
      "/k/prosopiki-frontida",
  }));
  const next = {
    ...d,
    themes,
    blogCategories: ["eyexia", "syntages"],
    showcaseIds: [ids.airfryer, ids.padR1, ids.scale, ids.watch, ids.blender, ids.purifier, ids.padX21, ...(hoover ? [hoover.id] : [])],
    calc: {
      ...(d.calc as object),
      recos: {
        bmi: [ids.scale, ids.watch],
        tdee: [ids.blender, ids.airfryer],
        whtr: [ids.padR1, ids.scale],
      },
    },
  };
  await db.cmsDocument.update({ where: { id: cms.id }, data: { data: next as Prisma.InputJsonValue, published: next as Prisma.InputJsonValue, publishedAt: new Date() } });
  console.log("✓ wellness.config ενημερώθηκε (πρόχειρο + δημοσιευμένο)");
}

main().finally(() => db.$disconnect());
