package com.example.backend.service;

import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.exception.ApiException;
import com.example.backend.util.VietnameseText;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/** Text alignment only. This does not assess phonemes, tones or pronunciation quality. */
@Service
public class ReadingComparisonService {
    public String normalize(String text) {
        return VietnameseText.nfc(text).toLowerCase(Locale.ROOT).replaceAll("[\\p{P}\\p{Z}\\s]+"," ").strip();
    }
    public Comparison compare(Item item,String transcript) {
        String actual=normalize(transcript);
        if(actual.isEmpty()) throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,"Chưa nhận ra lời đọc. Bé đọc rõ hơn rồi thử lại nhé.");
        if(actual.split(" ").length>500) throw new ApiException(HttpStatus.BAD_GATEWAY,"Bản nhận diện quá dài. Bé chia nhỏ bài đọc nhé.");
        List<String> accepted=item.acceptedTexts()==null||item.acceptedTexts().isEmpty()?List.of(item.sampleText()):item.acceptedTexts();
        Comparison legacy=accepted.stream().map(expected->align(expected,actual)).max(Comparator.comparingDouble(Comparison::accuracy)).orElseThrow();
        return legacy.withReadingMatch(ReadingMatchEvaluator.evaluate(accepted,actual));
    }
    private Comparison align(String expected,String actual) {
        String normalized=normalize(expected);
        String[] a=normalized.split(" "),b=actual.split(" ");
        int[][] d=new int[a.length+1][b.length+1];
        for(int i=0;i<=a.length;i++) d[i][0]=i;
        for(int j=0;j<=b.length;j++) d[0][j]=j;
        for(int i=1;i<=a.length;i++) for(int j=1;j<=b.length;j++)
            d[i][j]=Math.min(d[i-1][j]+1,Math.min(d[i][j-1]+1,d[i-1][j-1]+(a[i-1].equals(b[j-1])?0:1)));
        List<Word> words=new ArrayList<>();int i=a.length,j=b.length;
        while(i>0||j>0) {
            if(i>0&&j>0&&d[i][j]==d[i-1][j-1]+(a[i-1].equals(b[j-1])?0:1)) {
                words.add(new Word(a[i-1],b[j-1],a[i-1].equals(b[j-1])?"MATCH":"SUBSTITUTION"));i--;j--;
            } else if(i>0&&d[i][j]==d[i-1][j]+1) {words.add(new Word(a[--i],"","MISSING"));}
            else {words.add(new Word("",b[--j],"EXTRA"));}
        }
        Collections.reverse(words);
        double accuracy=Math.max(0,1.0-(double)d[a.length][b.length]/Math.max(a.length,b.length));
        return new Comparison(d[a.length][b.length]==0,Math.round(accuracy*10000)/10000.0,expected,normalized,actual,words,
                words.stream().filter(w->w.status().equals("MATCH")).map(Word::expected).toList(),
                words.stream().filter(w->!w.status().equals("MATCH")).map(w->w.expected().isEmpty()?w.recognized():w.expected()).toList());
    }
}
