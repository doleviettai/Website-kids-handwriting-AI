package com.example.backend;

import static org.assertj.core.api.Assertions.*;
import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.exception.ApiException;
import com.example.backend.service.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

class ReadingMatchTests {
    private final ReadingComparisonService compare=new ReadingComparisonService();
    private Item item(String text,String kind,String...accepted) {
        return new Item("test","test",kind,text,null,text,"",List.of(accepted),1,null);
    }
    private ReadingMatch score(String expected,String actual) {
        return compare.compare(item(expected,"WORD",expected),actual).readingMatch();
    }
    @Test void requestedDogCasesHaveActualPartsNotBuckets() {
        var exact=score("chó","chó");
        assertThat(exact.correct()).isTrue();assertThat(exact.percentage()).isEqualTo(100);
        var tone=score("chó","cho");
        assertThat(tone.matchingParts()).isEqualTo(2);assertThat(tone.totalParts()).isEqualTo(3);
        assertThat(tone.percentage()).isEqualTo(66.66);assertThat(tone.correct()).isFalse();
        assertThat(tone.practiceTips()).anyMatch(t->t.contains("dấu sắc"));
        var initial=score("chó","khó");
        assertThat(initial.percentage()).isEqualTo(66.66);
        assertThat(initial.practiceTips()).anyMatch(t->t.contains("âm đầu “ch”"));
        assertThat(score("chó","mèo").percentage()).isZero();
    }
    @Test void vowelInitialSyllablesOnlyCountExistingPartsAndPenalizeUnexpectedInitial() {
        assertThat(score("áo","áo").totalParts()).isEqualTo(2);
        assertThat(score("áo","ao").percentage()).isEqualTo(50);
        assertThat(score("ăn","căn").matchingParts()).isEqualTo(2);
        assertThat(score("ăn","căn").totalParts()).isEqualTo(3);
        assertThat(score("ăn","an").percentage()).isEqualTo(50); // ă remains part of the rhyme
        assertThat(score("ấm","âm").percentage()).isEqualTo(50);
    }
    @Test void sixTonesAreKeptWhileVowelShapeIsPreserved() {
        for(String s:List.of("ma","má","mà","mả","mã","mạ"))assertThat(score(s,s).percentage()).isEqualTo(100);
        assertThat(score("má","mà").percentage()).isEqualTo(66.66);
        assertThat(score("mẹ","mé").percentage()).isEqualTo(66.66);
        assertThat(score("gì","gi").percentage()).isEqualTo(66.66);
        assertThat(score("quả","qua").percentage()).isEqualTo(66.66);
        assertThat(score("giếng","giếng").syllables().getFirst().expectedParts().get("RHYME")).isEqualTo("iêng");
        assertThat(score("giết","giết").syllables().getFirst().expectedParts().get("RHYME")).isEqualTo("iêt");
        assertThat(score("MÈO!","ME\u0300O").percentage()).isEqualTo(100);
    }
    @Test void alignMissingAndExtraSyllablesBeforeComponentScoring() {
        var missing=score("bé yêu ba mẹ","bé yêu mẹ"); // 3+2+3+3 reference parts
        assertThat(missing.matchingParts()).isEqualTo(8);assertThat(missing.totalParts()).isEqualTo(11);
        assertThat(missing.percentage()).isEqualTo(72.72);
        assertThat(missing.syllables()).anyMatch(s->s.status().equals("MISSING")&&s.expected().equals("ba"));
        var extra=score("bé yêu ba mẹ","bé rất yêu ba mẹ");
        assertThat(extra.matchingParts()).isEqualTo(11);assertThat(extra.totalParts()).isEqualTo(14);
        assertThat(extra.percentage()).isEqualTo(78.57);
        assertThat(extra.syllables()).anyMatch(s->s.status().equals("EXTRA")&&s.recognized().equals("rất"));
        assertThat(extra.correct()).isFalse();
    }
    @Test void catalogLetterAliasesAreUsedInsteadOfExamples() {
        Item letter=item("b","LETTER","b","bờ","bê");
        for(String alias:letter.acceptedTexts())assertThat(compare.compare(letter,alias).readingMatch().percentage()).isEqualTo(100);
        assertThat(compare.compare(item("l","LETTER","l","lờ","e lờ"),"e lờ").readingMatch().correct()).isTrue();
        assertThat(compare.compare(item("a","LETTER","a"),"áo").readingMatch().correct()).isFalse();
        assertThat(compare.compare(letter,"bơ").readingMatch().correct()).isFalse();
    }
    @Test void noSpeechDoesNotProduceAScore() {
        for(String empty:List.of("","   ","..."))assertThatThrownBy(()->score("chó",empty)).isInstanceOf(ApiException.class);
    }
    @Test void exactThresholdsAndDecorativeStars() {
        int[] percentages={0,49,50,74,75,99,100};
        int[] stars={1,1,2,2,3,3,4};
        String[] messages={"Bé đã mạnh dạn đọc rồi! Mình nghe mẫu và thử lại nhé.",
                "Bé làm được một nửa rồi đó! Đọc chậm thêm chút nha.",
                "Gần đúng hết rồi! Chỉ còn một chút xíu nữa thôi.",
                "Tuyệt vời! Bé đọc khớp hoàn toàn rồi!"};
        for(int i=0;i<percentages.length;i++) {
            var result=ReadingMatchEvaluator.result(percentages[i],100,"",List.of(),List.of());
            assertThat(result.decorativeStars()).isEqualTo(stars[i]);
            assertThat(result.encouragement()).isEqualTo(messages[stars[i]-1]);
            assertThat(result.correct()).isEqualTo(percentages[i]==100);
            assertThat(result.percentage()).isEqualTo(percentages[i]);
        }
    }
    @Test void roundingCannotGrant100AndPartialValuesAreNotQuantized() {
        var result=ReadingMatchEvaluator.result(99999,100000,"",List.of(),List.of());
        assertThat(result.percentage()).isEqualTo(99.99);assertThat(result.correct()).isFalse();
        assertThat(ReadingMatchEvaluator.result(74999,100000,"",List.of(),List.of()).decorativeStars()).isEqualTo(2);
        assertThat(score("chó","cho").percentage()).isNotIn(25.0,50.0,75.0,100.0);
    }
    @Test void oldJsonRemainsReadableAndLegacyProgressFieldsDoNotChange() {
        String old="{\"matched\":false,\"accuracy\":0.0,\"expectedText\":\"chó\",\"normalizedExpected\":\"chó\",\"normalizedTranscript\":\"cho\",\"words\":[],\"matchedWords\":[],\"unmatchedWords\":[]}";
        Comparison loaded=new ObjectMapper().readValue(old,Comparison.class);
        assertThat(loaded.readingMatch()).isNull();assertThat(loaded.matched()).isFalse();
        var current=compare.compare(item("chó","WORD","chó"),"cho");
        assertThat(current.matched()).isFalse();assertThat(current.accuracy()).isZero();
        assertThat(current.readingMatch().percentage()).isEqualTo(66.66);
    }
}
