package com.example.backend.controller;

import com.example.backend.service.HomeworkDatasetService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/homework-dataset")
@RequiredArgsConstructor
public class HomeworkDatasetController {
    private final HomeworkDatasetService datasetService;

    @GetMapping("/summary")
    public HomeworkDatasetService.DatasetSummary summary() {
        return datasetService.summary();
    }

    @GetMapping(value = "/export", produces = "application/zip")
    public ResponseEntity<byte[]> exportZip() {
        byte[] zip = datasetService.exportZipBytes();
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType("application/zip"));
        headers.setContentDisposition(ContentDisposition.attachment().filename("homework-dataset.zip").build());
        return ResponseEntity.ok().headers(headers).body(zip);
    }
}
