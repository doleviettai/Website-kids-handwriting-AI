package com.example.backend.service;

import com.example.backend.dto.ReadingDtos.*;
import com.example.backend.exception.ApiException;
import java.io.IOException;
import java.util.*;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/** Versioned learning material, separate from user-editable handwriting lessons. */
@Service
public class ReadingCatalog {
    private final List<Lesson> lessons;
    private final Map<String,Item> items;
    public ReadingCatalog(ObjectMapper json) throws IOException {
        try(var input=new ClassPathResource("reading/catalog.json").getInputStream()) {
            lessons=List.of(json.readValue(input,Lesson[].class));
        }
        Map<String,Item> index=new LinkedHashMap<>();
        for(Lesson lesson:lessons) for(Item item:lesson.items()) {
            if(!lesson.id().equals(item.lessonId())||index.put(item.id(),item)!=null||item.acceptedTexts().isEmpty()
                    ||item.kind().equals("LETTER")&&(item.exampleText()==null||item.exampleText().isBlank()))
                throw new IllegalStateException("Reading catalog contains invalid/duplicate IDs");
        }
        items=Collections.unmodifiableMap(index);
    }
    public List<Lesson> lessons() {return lessons;}
    public List<Item> items() {return List.copyOf(items.values());}
    public Item item(String id) {Item item=items.get(id);if(item==null) throw new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy nội dung luyện đọc.");return item;}
    public Lesson lesson(String id) {return lessons.stream().filter(l->l.id().equals(id)).findFirst().orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Không tìm thấy bài luyện đọc."));}
}
