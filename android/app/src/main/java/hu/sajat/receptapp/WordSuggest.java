package hu.sajat.receptapp;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Névjavaslat a widget ablakához, az app nélkül; ugyanaz a szabály, mint a src/domain/words.ts-ben (suggestWords). */
final class WordSuggest {
    private WordSuggest() {}

    private static final class Hit {
        final String name;
        final int score;
        Hit(String name, int score) { this.name = name; this.score = score; }
    }

    static String key(String s) {
        String t = s.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
        return Normalizer.normalize(t, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
    }

    static List<String> suggest(List<String> words, String text, int max) {
        List<String> out = new ArrayList<>();
        String q = key(text);
        if (q.length() < 2) return out;
        int typo = q.length() >= 7 ? 2 : q.length() >= 4 ? 1 : 0;
        List<Hit> hits = new ArrayList<>();
        for (String name : words) {
            String k = key(name);
            if (k.equals(q)) continue;
            int rank = k.startsWith(q) ? 0 : k.contains(" " + q) ? 1 : q.length() >= 3 && k.contains(q) ? 2 : 3;
            if (rank == 3) {
                if (typo == 0) continue;
                int d = prefixDistance(q, k);
                if (d > typo) continue;
                rank += d;
            }
            hits.add(new Hit(name, rank));
        }
        // a szavak már névsorban jönnek, és a rendezés stabil
        hits.sort((a, b) -> a.score != b.score ? Integer.compare(a.score, b.score) : Integer.compare(a.name.length(), b.name.length()));
        for (int i = 0; i < Math.min(max, hits.size()); i++) out.add(hits.get(i).name);
        return out;
    }

    /** a q és a szó legjobban illő elejének távolsága (hány betű elírás) */
    private static int prefixDistance(String q, String w) {
        int[] row = new int[w.length() + 1];
        for (int j = 0; j < row.length; j++) row[j] = j;
        for (int i = 1; i <= q.length(); i++) {
            int[] next = new int[row.length];
            next[0] = i;
            for (int j = 1; j < row.length; j++) {
                next[j] = Math.min(Math.min(row[j], next[j - 1]) + 1, row[j - 1] + (q.charAt(i - 1) == w.charAt(j - 1) ? 0 : 1));
            }
            row = next;
        }
        int best = row[0];
        for (int d : row) best = Math.min(best, d);
        return best;
    }
}
