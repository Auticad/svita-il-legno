package io.github.auticad.svita;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class ApiTest {
    @Autowired MockMvc mvc;

    @Test
    void elencoLivelli() throws Exception {
        mvc.perform(get("/api/levels")).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(1)).andExpect(jsonPath("$[0].pieces").value(4));
    }

    @Test
    void livelloInesistente() throws Exception {
        mvc.perform(get("/api/levels/999")).andExpect(status().isNotFound());
    }

    @Test
    void validaSoluzioneIncorporata() throws Exception {
        // livello 1: 9 mosse della soluzione di riferimento
        String body = mvc.perform(get("/api/levels/1")).andReturn().getResponse().getContentAsString();
        var sol = new com.fasterxml.jackson.databind.ObjectMapper().readTree(body).get("sol");
        String req = "{\"moves\":" + sol + "}";
        mvc.perform(post("/api/levels/1/validate").contentType(MediaType.APPLICATION_JSON).content(req))
                .andExpect(status().isOk()).andExpect(jsonPath("$.valid").value(true)).andExpect(jsonPath("$.won").value(true));
    }

    @Test
    void mossaIllegaleRifiutata() throws Exception {
        mvc.perform(post("/api/levels/1/validate").contentType(MediaType.APPLICATION_JSON).content("{\"moves\":[[0,0]]}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.valid").value(false)).andExpect(jsonPath("$.failedAt").value(0));
    }

    @Test
    void suggerimentoDaStatoIniziale() throws Exception {
        mvc.perform(post("/api/levels/1/hint").contentType(MediaType.APPLICATION_JSON).content("{\"left\":0,\"occ\":0}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void stradaCompleta() throws Exception {
        mvc.perform(post("/api/levels/1/route").contentType(MediaType.APPLICATION_JSON).content("{\"left\":0,\"occ\":0}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("solved")).andExpect(jsonPath("$.path.length()").value(9));
    }

    @Test
    void corsAmmessoDaViteLocale() throws Exception {
        mvc.perform(post("/api/levels/1/route").contentType(MediaType.APPLICATION_JSON).header("Origin", "http://localhost:4173")
                        .content("{\"left\":0,\"occ\":0}"))
                .andExpect(status().isOk());
    }

    @Test
    void corsRifiutatoDaOrigineSconosciuta() throws Exception {
        mvc.perform(post("/api/levels/1/route").contentType(MediaType.APPLICATION_JSON).header("Origin", "https://evil.example")
                        .content("{\"left\":0,\"occ\":0}"))
                .andExpect(status().isForbidden());
    }
}
