package com.example.backend.service;

import com.example.backend.dto.ReadingDtos.*;
import java.text.Normalizer;
import java.util.*;

/** Orthographic components of ASR text; never measures acoustic pronunciation. */
public final class ReadingMatchEvaluator {
    private ReadingMatchEvaluator() {}
    private static final List<String> INITIALS=List.of("ngh","ch","gh","gi","kh","ng","nh","ph","qu","th","tr",
            "b","c","d","đ","g","h","k","l","m","n","p","r","s","t","v","x");
    private record Parts(String initial,String rhyme,String tone,String literal) {
        Map<String,String> values() {
            Map<String,String> result=new LinkedHashMap<>();
            if(literal!=null) { result.put("TEXT",literal); return result; }
            if(!initial.isEmpty())result.put("INITIAL",initial);
            result.put("RHYME",rhyme);result.put("TONE",tone);return result;
        }
    }
    private static Parts parts(String token) {
        StringBuilder stem=new StringBuilder();String tone="ngang";
        for(int point:Normalizer.normalize(token,Normalizer.Form.NFD).codePoints().toArray()) {
            String mark=switch(point) {
                case 0x300 -> "huyền";case 0x301 -> "sắc";case 0x303 -> "ngã";
                case 0x309 -> "hỏi";case 0x323 -> "nặng";default -> null;
            };
            if(mark!=null)tone=mark;else stem.appendCodePoint(point);
        }
        String base=Normalizer.normalize(stem,Normalizer.Form.NFC);
        if(!base.matches("[a-zđăâêôơư]+")||!base.matches(".*[aăâeêioôơuưy].*"))
            return new Parts("","","",token); // letter names may include the accepted literal "b", "đ", ...
        String initial="";
        for(String candidate:INITIALS)if(base.startsWith(candidate)){initial=candidate;break;}
        String rhyme=base.substring(initial.length());
        // Written i is shared in gì/gìn and before ê with a following coda (giếng/giết).
        if(initial.equals("gi")&&(!rhyme.matches(".*[aăâeêioôơuưy].*")||(rhyme.startsWith("ê")&&rhyme.length()>1)))rhyme="i"+rhyme;
        if(rhyme.isEmpty())return new Parts("","","",token);
        return new Parts(initial,rhyme,tone,null);
    }
    private record PairScore(int matched,int total) {}
    private static PairScore score(String expected,String actual) {
        Map<String,String> a=expected.isEmpty()?Map.of():parts(expected).values();
        Map<String,String> b=actual.isEmpty()?Map.of():parts(actual).values();
        Set<String> names=new LinkedHashSet<>(a.keySet());names.addAll(b.keySet());
        int matched=0;
        for(String name:names)if(a.containsKey(name)&&a.get(name).equals(b.get(name)))matched++;
        return new PairScore(matched,names.size());
    }
    public static ReadingMatch evaluate(List<String> accepted,String actual) {
        ReadingMatch best=null;
        for(String expected:accepted) {
            ReadingMatch candidate=align(expected,actual);
            if(best==null||(long)candidate.matchingParts()*best.totalParts()>(long)best.matchingParts()*candidate.totalParts())
                best=candidate;
        }
        if(best==null)throw new IllegalArgumentException("No reading reference");
        return best;
    }
    private static ReadingMatch align(String expected,String actual) {
        var normalize=new ReadingComparisonService();
        String[] a=normalize.normalize(expected).split(" "),b=actual.split(" ");
        int[][] distance=new int[a.length+1][b.length+1];
        for(int i=1;i<=a.length;i++)distance[i][0]=distance[i-1][0]+score(a[i-1],"").total();
        for(int j=1;j<=b.length;j++)distance[0][j]=distance[0][j-1]+score("",b[j-1]).total();
        for(int i=1;i<=a.length;i++)for(int j=1;j<=b.length;j++){
            PairScore pair=score(a[i-1],b[j-1]);
            distance[i][j]=Math.min(distance[i-1][j]+score(a[i-1],"").total(),
                    Math.min(distance[i][j-1]+score("",b[j-1]).total(),distance[i-1][j-1]+pair.total()-pair.matched()));
        }
        List<SyllableMatch> syllables=new ArrayList<>();int i=a.length,j=b.length;
        while(i>0||j>0) {
            if(i>0&&j>0) {
                PairScore pair=score(a[i-1],b[j-1]);
                if(distance[i][j]==distance[i-1][j-1]+pair.total()-pair.matched()) {
                    syllables.add(syllable(a[--i],b[--j]));continue;
                }
            }
            if(i>0&&distance[i][j]==distance[i-1][j]+score(a[i-1],"").total())syllables.add(syllable(a[--i],""));
            else syllables.add(syllable("",b[--j]));
        }
        Collections.reverse(syllables);
        int matched=syllables.stream().mapToInt(SyllableMatch::matchingParts).sum();
        int total=syllables.stream().mapToInt(SyllableMatch::totalParts).sum();
        List<String> tips=syllables.stream().flatMap(s->s.practiceTips().stream()).distinct().limit(6).toList();
        return result(matched,total,expected,syllables,tips);
    }
    private static SyllableMatch syllable(String expected,String actual) {
        PairScore pair=score(expected,actual);
        List<String> tips=new ArrayList<>();
        String status=expected.isEmpty()?"EXTRA":actual.isEmpty()?"MISSING":pair.matched()==pair.total()?"MATCH":"SUBSTITUTION";
        if(expected.isEmpty())tips.add("Máy nghe thêm tiếng “"+actual+"”. Bé thử chỉ đọc nội dung mẫu nhé.");
        else if(actual.isEmpty())tips.add("Con đọc thêm tiếng “"+expected+"” nhé.");
        else {
            var a=parts(expected).values();var b=parts(actual).values();
            if(a.containsKey("TEXT")||b.containsKey("TEXT")) {
                if(!expected.equals(actual))tips.add("Con nghe lại cách đọc “"+expected+"” nhé.");
            } else {
                if(!Objects.equals(a.get("INITIAL"),b.get("INITIAL")))
                    tips.add(a.containsKey("INITIAL")?"Con nghe lại âm đầu “"+a.get("INITIAL")+"” trong tiếng “"+expected+"” nhé."
                            :"Tiếng “"+expected+"” không có âm đầu. Con nghe mẫu rồi đọc lại nhé.");
                if(!Objects.equals(a.get("RHYME"),b.get("RHYME")))
                    tips.add("Con chú ý vần “"+a.get("RHYME")+"” trong tiếng “"+expected+"” nhé.");
                if(!Objects.equals(a.get("TONE"),b.get("TONE")))
                    tips.add("Con chú ý "+(a.get("TONE").equals("ngang")?"thanh ngang":"dấu "+a.get("TONE"))+" trong tiếng “"+expected+"” nhé.");
            }
        }
        return new SyllableMatch(expected,actual,status,
                expected.isEmpty()?Map.of():parts(expected).values(),actual.isEmpty()?Map.of():parts(actual).values(),
                pair.matched(),pair.total(),tips);
    }
    /** Exact integer thresholds; truncating presentation can never turn an error into 100%. */
    public static ReadingMatch result(int matched,int total,String expected,List<SyllableMatch> syllables,List<String> tips) {
        if(total<=0||matched<0||matched>total)throw new IllegalArgumentException("Invalid component counts");
        boolean correct=matched==total;
        double percentage=correct?100:Math.floor((double)matched*10000/total)/100;
        int stars=correct?4:(long)matched*100>=75L*total?3:(long)matched*100>=50L*total?2:1;
        String encouragement=switch(stars) {
            case 1 -> "Bé đã mạnh dạn đọc rồi! Mình nghe mẫu và thử lại nhé.";
            case 2 -> "Bé làm được một nửa rồi đó! Đọc chậm thêm chút nha.";
            case 3 -> "Gần đúng hết rồi! Chỉ còn một chút xíu nữa thôi.";
            default -> "Tuyệt vời! Bé đọc khớp hoàn toàn rồi!";
        };
        return new ReadingMatch("SYLLABLE_PARTS_V1",correct,percentage,matched,total,expected,stars,encouragement,syllables,tips);
    }
}
