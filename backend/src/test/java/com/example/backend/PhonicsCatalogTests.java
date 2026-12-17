package com.example.backend;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import com.example.backend.dto.ExtendedLearningDtos.PhonicsExample;
import com.example.backend.service.*;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

/** No Spring context, database, ASR or user data. */
class PhonicsCatalogTests {
    final ObjectMapper json = new ObjectMapper();
    final ReadingCatalog reading = new ReadingCatalog(json);
    final VietnameseQuestionFactory factory = new VietnameseQuestionFactory(reading, mock(NumberQuestionFactory.class), json);
    PhonicsCatalogTests() throws Exception {}
    PhonicsExample word(String id) { return factory.catalog().examples().stream().filter(e -> e.itemId().equals(id)).findFirst().orElseThrow(); }

    @Test void requiredWordsIncludeBaseSyllableToneAndTheAccentedCompleteWord() {
        var expected = Map.of(
            "word-ba", List.of("bờ","a","ba"),
            "word-me", List.of("mờ","e","me","nặng","mẹ"),
            "word-be", List.of("bờ","e","be","sắc","bé"),
            "animal-fish", List.of("cờ","a","ca","sắc","cá"),
            "word-nha", List.of("nhờ","a","nha","huyền","nhà"));
        expected.forEach((id, sequence) -> assertThat(word(id).spellingSequence()).isEqualTo(sequence));
        assertThat(word("word-me").baseSyllable()).isEqualTo("me");
        assertThat(word("word-me").completeWord()).isEqualTo("mẹ");
        assertThat(word("word-me").tone()).isEqualTo("nặng");
    }

    @Test void everyCuratedSequenceEndsInTheRealReadingTargetAndCheckedSyllablesAreExplicit() {
        assertThat(factory.catalog().examples()).hasSize(18);
        for (var example : factory.catalog().examples()) {
            assertThat(example.completeWord()).isEqualTo(reading.item(example.itemId()).sampleText());
            assertThat(example.spellingSequence().getLast()).isEqualTo(example.completeWord());
            assertThat(example.rhymeName()).isNotBlank();
            assertThat(example.tone()).isIn("ngang","sắc","huyền","hỏi","ngã","nặng");
        }
        assertThat(word("animal-duck").baseSyllable()).isNull();
        assertThat(word("animal-duck").spellingSequence()).containsExactly("vờ","ít","nặng","vịt");
        assertThat(word("object-pen").baseSyllable()).isNull();
        assertThat(word("object-pen").spellingSequence()).doesNotContain("but");
    }

    @Test void serializedApiKeepsVietnameseAccentsAndExistingExerciseFields() throws Exception {
        var payload = json.readTree(json.writeValueAsString(word("word-me")));
        assertThat(payload.at("/initialName").asString()).isEqualTo("mờ");
        assertThat(payload.at("/baseSyllable").asString()).isEqualTo("me");
        assertThat(payload.at("/completeWord").asString()).isEqualTo("mẹ");
        assertThat(payload.at("/spellingSequence/3").asString()).isEqualTo("nặng");
        assertThat(word("animal-cat").parts()).contains("huyền","mèo");
    }
}
