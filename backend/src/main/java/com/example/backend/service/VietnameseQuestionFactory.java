package com.example.backend.service;

import com.example.backend.dto.ExtendedLearningDtos.*;
import com.example.backend.dto.ReadingDtos.Item;
import com.example.backend.service.NumberQuestionFactory.*;
import java.io.IOException;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/** Curated orthographic exercises; never claims to score speech phonemes. */
@Service
public class VietnameseQuestionFactory {
    public static final List<String> ACTIVITIES=List.of("INITIAL_SOUND","RHYME","BLEND","IMAGE_WORD","AUDIO_MEMORY","MISSING_LETTER","MISSING_NUMBER","DAILY_CHALLENGE");
    private final ReadingCatalog reading;
    private final NumberQuestionFactory numbers;
    private final List<PhonicsExample> examples;
    public VietnameseQuestionFactory(ReadingCatalog reading,NumberQuestionFactory numbers,ObjectMapper json) throws IOException {
        this.reading=reading;this.numbers=numbers;
        try(var input=new ClassPathResource("reading/phonics.json").getInputStream()){examples=List.of(json.readValue(input,PhonicsExample[].class));}
        for(var example:examples) {
            var item=reading.item(example.itemId());
            if(example.spellingSequence()==null||example.spellingSequence().isEmpty()
                    ||!item.sampleText().equals(example.completeWord())
                    ||!example.completeWord().equals(example.spellingSequence().getLast())
                    ||example.tone()==null||example.rhymeName()==null)
                throw new IllegalStateException("Invalid curated Vietnamese pronunciation sequence");
        }
    }
    public VietnameseCatalog catalog() {
        return new VietnameseCatalog(List.of(
                new ActivityDefinition("INITIAL_SOUND","Tìm âm đầu","Nghe từ và chọn chữ hoặc nhóm chữ ghi âm đầu."),
                new ActivityDefinition("RHYME","Khám phá vần","Nhận biết phần vần trong những từ quen thuộc."),
                new ActivityDefinition("BLEND","Cùng đánh vần","Nghe các phần đã tách sẵn rồi tìm từ tương ứng."),
                new ActivityDefinition("IMAGE_WORD","Hình nào, từ ấy","Nhìn hình và chọn đúng tên gọi."),
                new ActivityDefinition("AUDIO_MEMORY","Trí nhớ âm thanh","Lật thẻ, nghe và tìm các cặp cùng một từ."),
                new ActivityDefinition("MISSING_LETTER","Chữ nào còn thiếu?","Chọn chữ để hoàn thành từ trong hình."),
                new ActivityDefinition("MISSING_NUMBER","Số nào còn thiếu?","Hoàn thành những dãy số ngắn."),
                new ActivityDefinition("DAILY_CHALLENGE","Thử thách hôm nay","Năm hoạt động nhỏ, lưu kết quả riêng cho mỗi ngày.")),examples);
    }
    public Plan create(String activity,String ageBand,int difficulty,Random random) {
        if(activity.equals("MISSING_NUMBER"))return numbers.create(activity,ageBand,difficulty,random);
        List<Round> rounds=new ArrayList<>();
        for(int i=0;i<5;i++) {
            String type=activity.equals("DAILY_CHALLENGE")?List.of("INITIAL_SOUND","RHYME","BLEND","IMAGE_WORD","MISSING_LETTER").get(i):activity;
            rounds.add(round(type,i,difficulty,random));
        }
        return new Plan(rounds);
    }
    private Round round(String type,int index,int difficulty,Random random) {
        var pool=new ArrayList<>(examples.stream().filter(e->!e.onset().isEmpty()).toList());Collections.shuffle(pool,random);
        PhonicsExample example=pool.get(index%pool.size());Item item=reading.item(example.itemId());
        String prompt="",audio=item.sampleText(),expected="",masked=null;List<String> parts=List.of();List<Choice> choices=List.of();List<Pair> pairs=List.of();List<MemoryCard> cards=List.of();
        switch(type) {
            case "INITIAL_SOUND","RHYME" -> {
                boolean initial=type.equals("INITIAL_SOUND");expected=initial?example.onset():example.rhyme();
                prompt=initial?"Nghe từ rồi tìm chữ ghi âm đầu nhé!":"Tìm vần của từ trong hình nhé!";
                var options=new LinkedHashSet<String>();options.add(expected);
                for(var other:pool){String value=initial?other.onset():other.rhyme();if(!value.isEmpty()&&options.size()<difficulty+2)options.add(value);}
                var values=new ArrayList<>(options);Collections.shuffle(values,random);choices=values.stream().map(v->new Choice(v,v,v,null,null)).toList();
            }
            case "BLEND","IMAGE_WORD" -> {
                expected=item.id();prompt=type.equals("BLEND")?"Nghe từng phần rồi chọn từ đã ghép nhé!":"Nhìn hình và chọn đúng tên nhé!";
                parts=type.equals("BLEND")?example.spellingSequence():List.of();audio=type.equals("BLEND")?String.join(", ",parts):null;
                var options=new ArrayList<Choice>();options.add(wordChoice(item));for(var other:pool)if(!other.itemId().equals(item.id())&&options.size()<difficulty+2)options.add(wordChoice(reading.item(other.itemId())));
                Collections.shuffle(options,random);choices=options;
            }
            case "MISSING_LETTER" -> {
                expected=item.text().substring(0,1);masked="□"+item.text().substring(1);prompt="Chọn chữ còn thiếu trong từ nhé!";
                List<String> values=new ArrayList<>();values.add(expected);for(var letter:reading.lesson("alphabet").items())if(!values.contains(letter.text())&&values.size()<difficulty+2)values.add(letter.text());Collections.shuffle(values,random);
                choices=values.stream().map(v->new Choice(v,v,v,null,null)).toList();
            }
            case "AUDIO_MEMORY" -> {
                prompt="Lật thẻ, nghe tên và tìm những đôi bạn giống nhau nhé!";audio=null;
                List<MemoryCard> values=new ArrayList<>();List<Pair> targets=new ArrayList<>();int count=Math.min(4,difficulty+1);
                for(int i=0;i<count;i++) {
                    Item word=reading.item(pool.get(i).itemId());String left=UUID.randomUUID().toString(),right=UUID.randomUUID().toString();
                    values.add(new MemoryCard(left,true,false,word.text(),word.sampleText(),word.illustration()));
                    values.add(new MemoryCard(right,true,false,word.text(),word.sampleText(),word.illustration()));targets.add(new Pair(left,right));
                }
                Collections.shuffle(values,random);cards=values;pairs=targets;expected="";
            }
            default -> throw new IllegalArgumentException("Unsupported Vietnamese activity");
        }
        Question q=new Question(index,type,prompt,audio,item.illustration(),null,List.of(),null,null,parts,masked,choices,item,List.of(),List.of(),cards);
        return new Round(type.equals("AUDIO_MEMORY")?"audio-memory":item.id(),q,expected,List.of(),pairs);
    }
    private Choice wordChoice(Item item){return new Choice(item.id(),item.text(),item.sampleText(),item.illustration(),null);}
}
