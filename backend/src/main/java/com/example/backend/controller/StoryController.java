package com.example.backend.controller;

import com.example.backend.dto.StoryDtos.*;
import com.example.backend.service.StoryService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

@RestController @RequiredArgsConstructor @RequestMapping("/api/stories")
public class StoryController {
    private final StoryService stories;
    @GetMapping public Catalog catalog(@AuthenticationPrincipal Jwt jwt,@RequestParam long studentId){return stories.catalog(uid(jwt),studentId);}
    @GetMapping("/{id}") public Detail story(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@RequestParam long studentId){return stories.detail(uid(jwt),studentId,id);}
    @PostMapping("/sessions") public Session start(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody Start input){return stories.start(uid(jwt),input);}
    @GetMapping("/sessions/{id}") public Session session(@AuthenticationPrincipal Jwt jwt,@PathVariable String id){return stories.session(uid(jwt),id);}
    @PostMapping("/sessions/{id}/answers") public Session answer(@AuthenticationPrincipal Jwt jwt,@PathVariable String id,@Valid @RequestBody Answer input){return stories.answer(uid(jwt),id,input);}
    @GetMapping("/students/{id}/history") public History history(@AuthenticationPrincipal Jwt jwt,@PathVariable long id,@RequestParam(defaultValue="0") int page){return stories.history(uid(jwt),id,page);}
    private long uid(Jwt jwt){return Long.parseLong(jwt.getSubject());}
}
