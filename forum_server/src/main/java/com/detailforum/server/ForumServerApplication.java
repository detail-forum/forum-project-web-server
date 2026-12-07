package com.detailforum.server;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

import java.util.TimeZone;

@SpringBootApplication
@EnableJpaAuditing
public class ForumServerApplication {

	public static void main(String[] args) {
		// 작성 시각(@CreatedDate)과 LocalDateTime.now()는 JVM 기본 시간대를 따른다. 컨테이너 기본값(UTC)이면
		// 한국 시간으로 저장한다는 DB 설정(jdbc.time_zone)과 9시간 어긋나므로, 어디서 띄우든 서울로 고정한다.
		TimeZone.setDefault(TimeZone.getTimeZone("Asia/Seoul"));
		SpringApplication.run(ForumServerApplication.class, args);
	}

}
